/* =========================================================
   1. CONFIGURACIÓN Y ESTADO GLOBAL
   ========================================================= */
const URL_SCRIPT_FIJA = "https://script.google.com/macros/s/AKfycbwgMN-HFvPqNfGb-4LYzfekQkoivYaPKugJd80kLdf6AvpBss873mNP7EJNk26lAq2QVA/exec";
const OBRAS = ["Los Olivos", "Nuevo Amanecer", "Los Heraldos", "SJL", "Belaunde"];
const PERIODOS_CUOTAS = [
  "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06",
  "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
  "2027-01", "2027-02"
];

let DB = {
  matriculados: [],
  asistencia: [],
  evangelismo: [],
  cuotas: [],
  historialInactividad: [],
  historialCurso: [],
  multasPolo: []
};
let formState = {};
let visitasCache = {};
let chartAsis = null, chartDona = null, chartEvang = null;
let chartVarTratados = null, chartVarEvang = null, chartVarHermanos = null;
let activeLoginTimeout = null;
let memoriaPin = "";
let pickerViernes = null;
let pickersCandidatos = {};
let panelAbiertoActual = null;
let subtabMatriculadosActual = "activos";
window.resumenCopiar = "";

function getUrlActiva() {
  return URL_SCRIPT_FIJA;
}

/* =========================================================
   2. ALMACENAMIENTO LOCAL Y UTILIDADES DE FECHA LOCAL
   ========================================================= */
function guardarStorageSeguro(clave, valor) {
  try { localStorage.setItem(clave, valor); } catch (e) {}
  try { sessionStorage.setItem(clave, valor); } catch (e) {}
}

function leerStorageSeguro(clave) {
  try {
    const v1 = localStorage.getItem(clave);
    if (v1 !== null && v1 !== "") return v1;
  } catch (e) {}
  try {
    const v2 = sessionStorage.getItem(clave);
    if (v2 !== null && v2 !== "") return v2;
  } catch (e) {}
  return "";
}

function normalizarDB(data) {
  const rawHist = Array.isArray(data?.historial_inactividad)
    ? data.historial_inactividad
    : (Array.isArray(data?.historialInactividad) ? data.historialInactividad : []);

  const rawCurso = Array.isArray(data?.historial_curso)
    ? data.historial_curso
    : (Array.isArray(data?.historialCurso) ? data.historialCurso : []);

  return {
    matriculados: Array.isArray(data?.matriculados) ? data.matriculados : [],
    asistencia: Array.isArray(data?.asistencia) ? data.asistencia : [],
    evangelismo: Array.isArray(data?.evangelismo) ? data.evangelismo : [],
    cuotas: Array.isArray(data?.cuotas) ? data.cuotas : [],
    historialInactividad: rawHist.map(h => ({
      ID_Hermano: String(h.ID_Hermano || h.id_hermano || "").trim(),
      Nombres_Apellidos: String(h.Nombres_Apellidos || h.nombre || "").trim(),
      Obra: String(h.Obra || h.obra || "").trim(),
      Fecha_Inicio: claveFecha(h.Fecha_Inicio || h.fecha_inicio),
      Fecha_Fin: claveFecha(h.Fecha_Fin || h.fecha_fin),
      Motivo: String(h.Motivo || h.motivo || "").trim()
    })),
    historialCurso: rawCurso.map(c => ({
      ID_Registro: String(c.ID_Registro || c.id_registro || "").trim(),
      ID_Hermano: String(c.ID_Hermano || c.id_hermano || "").trim(),
      Nombres_Apellidos: String(c.Nombres_Apellidos || c.nombre || "").trim(),
      Obra: String(c.Obra || c.Obras || c.obra || "").trim(),
      Fecha_Inicio: claveFecha(c.Fecha_Inicio || c.fecha_inicio),
      Fecha_Fin: claveFecha(c.Fecha_Fin || c.fecha_fin),
      Resultado: String(c.Resultado || c.resultado || "").trim(),
      Observacion: String(c.Observacion || c.observacion || "").trim()
    })),
    multasPolo: Array.isArray(data?.multas_polo) ? data.multas_polo : []
  };
}

function cargarCacheVisitas() {
  try {
    const raw = leerStorageSeguro("adalpe_visitas_cache");
    visitasCache = raw ? JSON.parse(raw) : {};
  } catch (e) {
    visitasCache = {};
  }
}

function guardarCacheVisitas() {
  try {
    guardarStorageSeguro("adalpe_visitas_cache", JSON.stringify(visitasCache));
  } catch (e) {}
}

function fechaLocalIso(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, "0");
  const d = String(dateObj.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function claveFecha(val) {
  if (!val) return "";
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.substring(0, 10);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [d, m, y] = s.split("/");
    return `${y}-${m}-${d}`;
  }
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) {
    const [d, m, y] = s.split("-");
    return `${y}-${m}-${d}`;
  }
  const dObj = new Date(s);
  if (!isNaN(dObj.getTime())) {
    return fechaLocalIso(dObj);
  }
  return s.substring(0, 10);
}

function fechaDMA(val) {
  const iso = claveFecha(val);
  const p = iso.split("-");
  return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : String(val || "");
}

function calcularSemanasCurso(fechaInicioIso, fechaFinIso) {
  const ini = claveFecha(fechaInicioIso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ini)) return 0;
  const fin = /^\d{4}-\d{2}-\d{2}$/.test(claveFecha(fechaFinIso))
    ? claveFecha(fechaFinIso)
    : fechaLocalIso(new Date());

  const dIni = new Date(Number(ini.slice(0, 4)), Number(ini.slice(5, 7)) - 1, Number(ini.slice(8, 10)));
  const dFin = new Date(Number(fin.slice(0, 4)), Number(fin.slice(5, 7)) - 1, Number(fin.slice(8, 10)));
  const diffDias = Math.max(0, Math.round((dFin.getTime() - dIni.getTime()) / 86400000));
  return Math.max(1, Math.ceil(diffDias / 7));
}

function mesClave(val, fechaVal) {
  if (val) {
    const s = String(val).trim();
    if (/^\d{4}-\d{2}/.test(s)) return s.substring(0, 7);
  }
  const f = claveFecha(fechaVal);
  if (/^\d{4}-\d{2}-\d{2}$/.test(f)) return f.substring(0, 7);
  if (val) {
    const dObj = new Date(String(val).trim());
    if (!isNaN(dObj.getTime())) {
      return `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, "0")}`;
    }
  }
  return "";
}

function obtenerPrimerViernesMesLocal(anio, mesIndex0) {
  const d = new Date(anio, mesIndex0, 1, 23, 59, 59, 999);
  const diff = (5 - d.getDay() + 7) % 7;
  d.setDate(1 + diff);
  return d;
}

function obtenerMomentoBloqueoMes(mesYyyyMm) {
  if (!/^\d{4}-\d{2}$/.test(mesYyyyMm)) return null;
  const anio = Number(mesYyyyMm.slice(0, 4));
  const mesIdx0 = Number(mesYyyyMm.slice(5, 7)) - 1;
  return obtenerPrimerViernesMesLocal(anio, mesIdx0 + 1);
}

function esMesCerrado(fechaIso, ahoraDate = new Date()) {
  const f = claveFecha(fechaIso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const mesRegistro = f.substring(0, 7);
  const momentoCierre = obtenerMomentoBloqueoMes(mesRegistro);
  if (!momentoCierre) return false;
  return ahoraDate.getTime() > momentoCierre.getTime();
}

function normalizarEstado(val) {
  return String(val || "").trim();
}

function normalizarObraTexto(val) {
  const s = String(val || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (s === "lo" || s === "l o" || s.includes("los olivos") || s.includes("central")) return "Los Olivos";
  if (s === "lh" || s === "l h" || s.includes("heraldos")) return "Los Heraldos";
  if (s.includes("belaunde")) return "Belaunde";
  if (s === "na" || s === "n a" || s.includes("nuevo amanecer") || s.includes("amanecer")) return "Nuevo Amanecer";
  if (s === "sjl" || s === "s j l" || s.includes("san juan")) return "SJL";
  return String(val || "").trim();
}

function obtenerObraEnFecha(hermano, fechaIso, registroAsisExistente) {
  const fIso = claveFecha(fechaIso);
  const idH = typeof hermano === "object" && hermano !== null
    ? String(hermano.ID || hermano.ID_Hermano || "").trim()
    : String(hermano || "").trim();

  const reg = registroAsisExistente || (
    idH && fIso
      ? (DB.asistencia || []).find(a =>
          String(a.ID_Hermano || "").trim() === idH &&
          claveFecha(a.Fecha) === fIso
        )
      : null
  );

  if (reg && String(reg.Obra || "").trim() !== "") {
    return normalizarObraTexto(reg.Obra) || String(reg.Obra || "").trim();
  }

  const obraActual = typeof hermano === "object" && hermano !== null ? String(hermano.Obra || "").trim() : "";
  return normalizarObraTexto(obraActual) || obraActual || OBRAS[0];
}

function extraerTextoObservacion(regOrObs) {
  if (!regOrObs) return "";
  if (typeof regOrObs === "string") return regOrObs;
  if (typeof regOrObs === "object") {
    const keys = [
      "Observacion", "observacion",
      "Observaciones", "observaciones",
      "Motivo", "motivo",
      "Nota", "nota",
      "Detalle", "detalle",
      "Comentario", "comentario"
    ];
    const direct = keys
      .map(k => (regOrObs[k] !== undefined && regOrObs[k] !== null ? String(regOrObs[k]) : ""))
      .filter(Boolean)
      .join(" ");
    if (direct.trim()) return direct;

    const ignoredKeys = new Set([
      "id", "id_hermano", "ID", "ID_Hermano",
      "nombre", "nombres", "Nombres_Apellidos",
      "obra", "Obra", "sede_asistencia", "Sede_Asistencia",
      "fecha", "Fecha", "anio_mes", "Anio_Mes",
      "codigo", "Codigo", "en_van", "En_Van"
    ]);
    return Object.entries(regOrObs)
      .filter(([k, v]) => !ignoredKeys.has(k) && v !== undefined && v !== null && typeof v !== "object")
      .map(([, v]) => String(v).trim())
      .filter(Boolean)
      .join(" ");
  }
  return "";
}

function obtenerEtiquetaSuspension(regOrObs) {
  const txt = extraerTextoObservacion(regOrObs).trim();
  const txtNorm = txt
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (txtNorm.includes("suspension") || txtNorm.includes("limpieza")) {
    return txt || "Suspensión";
  }
  return "";
}

function parsearCodigoAsistencia(valOrReg, obsOpcional) {
  let val = valOrReg;
  let obsSource = obsOpcional;

  if (valOrReg && typeof valOrReg === "object") {
    val = valOrReg.Codigo;
    obsSource = obsOpcional !== undefined ? obsOpcional : valOrReg;
  }

  if (obtenerEtiquetaSuspension(obsSource)) {
    return null;
  }

  if (val === "" || val === null || val === undefined) {
    return null;
  }

  const num = Number(String(val).trim());
  if (!Number.isFinite(num)) return null;
  if (num === 3) return 1;
  if (num === 0 || num === 1 || num === 2) return num;
  return null;
}

function obtenerViernesMasReciente(fechaBase) {
  const d = new Date(fechaBase.getFullYear(), fechaBase.getMonth(), fechaBase.getDate());
  const diff = (d.getDay() + 2) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

function obtenerSiguienteViernesIso(fechaBaseIso) {
  const iso = claveFecha(fechaBaseIso);
  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
    : obtenerViernesMasReciente(new Date());

  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  let diasHastaViernes = (5 - d.getDay() + 7) % 7;
  if (diasHastaViernes === 0) diasHastaViernes = 7;
  d.setDate(d.getDate() + diasHastaViernes);
  return fechaLocalIso(d);
}

function estaBloqueadoEnFecha(hermano, fechaConsultaIso) {
  const fIso = claveFecha(fechaConsultaIso);
  if (!fIso) return false;

  const idH = typeof hermano === "object" && hermano !== null
    ? String(hermano.ID || hermano.ID_Hermano || "").trim()
    : String(hermano || "").trim();

  if (idH && Array.isArray(DB.historialCurso) && DB.historialCurso.length > 0) {
    const tramosCurso = DB.historialCurso.filter(c => String(c.ID_Hermano || "").trim() === idH);
    if (tramosCurso.length > 0) {
      return tramosCurso.some(t => {
        const ini = claveFecha(t.Fecha_Inicio);
        const fin = claveFecha(t.Fecha_Fin);
        if (!ini || fIso < ini) return false;
        if (!fin) return fIso >= ini;
        return fIso >= ini && fIso < fin;
      });
    }
  }

  if (typeof hermano === "object" && hermano !== null) {
    if (normalizarEstado(hermano.Estado) !== "En Clases") return false;
    const fCurso = claveFecha(hermano.Fecha_Curso);
    if (!fCurso) return false;
    return fIso >= fCurso;
  }

  return false;
}

function estaInactivoEnFecha(hermanoOrId, fechaConsultaIso) {
  const fIso = claveFecha(fechaConsultaIso);
  if (!fIso) return false;

  const idH = typeof hermanoOrId === "object" && hermanoOrId !== null
    ? String(hermanoOrId.ID || hermanoOrId.ID_Hermano || "").trim()
    : String(hermanoOrId || "").trim();

  if (!idH) return false;

  const tramos = (DB.historialInactividad || []).filter(h => String(h.ID_Hermano || "").trim() === idH);
  if (tramos.length > 0) {
    return tramos.some(t => {
      const ini = claveFecha(t.Fecha_Inicio);
      const fin = claveFecha(t.Fecha_Fin);
      if (!ini || fIso < ini) return false;
      if (!fin) return fIso >= ini;
      return fIso >= ini && fIso < fin;
    });
  }

  if (typeof hermanoOrId === "object" && hermanoOrId !== null) {
    if (normalizarEstado(hermanoOrId.Estado) === "Inactivo") {
      const fCambio = claveFecha(hermanoOrId.Fecha_Cambio_Estado);
      return !fCambio || fIso >= fCambio;
    }
  }

  return false;
}

function esCandidatoCurso(hermano) {
  const est = normalizarEstado(hermano.Estado);
  if (est === "Inactivo") return false;

  const motivoTxt = String(hermano.Motivo_Clases || "").trim().toUpperCase();
  if (est === "Activo" && motivoTxt.includes("APTO")) return false;

  const inj = Number(hermano.Injustificadas_Mes_Actual) || 0;
  const just = Number(hermano.Justificadas_Mes_Actual) || 0;
  if (est === "Activo") {
    return inj >= 3 || just >= 4;
  }
  if (est === "En Clases") {
    return !claveFecha(hermano.Fecha_Curso);
  }
  return false;
}

function inicializarSelectorSoloViernes() {
  const ahora = new Date();
  const viernesInicial = obtenerViernesMasReciente(ahora);
  const inputEl = document.getElementById("reg-fecha");
  if (!inputEl) return;

  if (typeof flatpickr === "function") {
    pickerViernes = flatpickr(inputEl, {
      locale: (window.flatpickr && flatpickr.l10ns && flatpickr.l10ns.es) ? flatpickr.l10ns.es : "default",
      dateFormat: "Y-m-d",
      altInput: true,
      altFormat: "d/m/Y",
      altInputClass: "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold bg-white cursor-pointer",
      defaultDate: viernesInicial,
      disableMobile: true,
      enable: [
        function(date) {
          return date.getDay() === 5;
        }
      ],
      onChange: function() {
        cargarFormularioFecha();
        renderCandidatos();
      }
    });
  } else {
    inputEl.value = fechaLocalIso(viernesInicial);
  }
}

/* =========================================================
   3. INICIO, AUTENTICACIÓN Y CONEXIÓN GOOGLE SHEETS
   ========================================================= */
window.onload = () => {
  cargarCacheVisitas();
  inicializarSelectorSoloViernes();
  guardarStorageSeguro("adalpe_url", URL_SCRIPT_FIJA);
  const pinGuardado = leerStorageSeguro("adalpe_pin");
  const inp = document.getElementById("input-pin");
  if (inp) {
    if (pinGuardado) inp.value = pinGuardado;
    inp.focus();
  }
};

function resetBotonLogin() {
  const btn = document.getElementById("btn-ingresar");
  if (btn) {
    btn.disabled = false;
    btn.textContent = "Ingresar";
  }
}

function conectarSistema() {
  const inp = document.getElementById("input-pin");
  const errEl = document.getElementById("login-error");
  const pin = inp.value.trim();

  if (!pin) {
    errEl.textContent = "Escribe la clave de acceso para ingresar.";
    errEl.classList.remove("hidden");
    inp.focus();
    return;
  }

  memoriaPin = pin;
  errEl.classList.add("hidden");
  guardarStorageSeguro("adalpe_url", URL_SCRIPT_FIJA);
  guardarStorageSeguro("adalpe_pin", pin);

  const btn = document.getElementById("btn-ingresar");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Conectando...";
  }

  cargarDatos(pin);
}

function extraerJsonDeRespuesta(rawText) {
  const txt = String(rawText || "").trim();
  if (!txt) return null;
  if (txt.startsWith("{")) return JSON.parse(txt);
  const match = txt.match(/^[a-zA-Z0-9_.$]+\s*\(([\s\S]*)\)\s*;?\s*$/);
  if (match && match[1]) {
    return JSON.parse(match[1]);
  }
  return null;
}

function procesarDatosRecibidos(data, errEl) {
  if (!data || data.status !== "ok") {
    errEl.textContent = (data && data.message) || "Clave incorrecta o acceso denegado.";
    errEl.classList.remove("hidden");
    document.getElementById("login-screen").classList.remove("hidden");
    return;
  }

  DB = normalizarDB(data);
  document.getElementById("login-screen").classList.add("hidden");
  const dockEl = document.getElementById("floating-dock");
  if (dockEl && !document.body.classList.contains("presentation-mode")) {
    dockEl.style.display = "flex";
  }
  try {
    inicializarFiltros();
    renderDashboard();
    poblarSelectorResumenSemanal();
    renderResumenSemanal();
    renderWidgetClases();
    renderWidgetMultas();
    cargarFormularioFecha();
    renderCuotas();
    renderMatriculados();
    renderCandidatos();
  } catch (err) {
    console.error("Error al renderizar:", err);
  }
}

function cargarDatos(pinOverride) {
  const url = getUrlActiva();
  const pin = (
    pinOverride !== undefined
      ? pinOverride
      : (memoriaPin || leerStorageSeguro("adalpe_pin") || document.getElementById("input-pin").value.trim())
  );
  const errEl = document.getElementById("login-error");
  const loginVisible = !document.getElementById("login-screen").classList.contains("hidden");

  if (loginVisible) {
    errEl.classList.add("hidden");
  }

  if (activeLoginTimeout) {
    clearTimeout(activeLoginTimeout);
    activeLoginTimeout = null;
  }

  const sep = url.includes("?") ? "&" : "?";
  const baseQuery = `${url}${sep}action=getAll&pin=${encodeURIComponent(pin)}&_=${Date.now()}`;
  let finalizado = false;

  const limpiar = () => {
    if (activeLoginTimeout) {
      clearTimeout(activeLoginTimeout);
      activeLoginTimeout = null;
    }
    resetBotonLogin();
  };

  const ejecutarJsonp = () => {
    if (finalizado) return;
    const cbName = "adalpeCallback_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
    const script = document.createElement("script");

    const limpiarScript = () => {
      try { delete window[cbName]; } catch (e) {}
      if (script.parentNode) script.remove();
    };

    activeLoginTimeout = setTimeout(() => {
      if (finalizado) return;
      finalizado = true;
      limpiarScript();
      limpiar();
      if (!document.getElementById("login-screen").classList.contains("hidden")) {
        errEl.textContent = "Tiempo de espera agotado. Si estás en el navegador interno de una app, ábrelo en Safari.";
        errEl.classList.remove("hidden");
      }
    }, 12000);

    window[cbName] = (data) => {
      if (finalizado) return;
      finalizado = true;
      limpiarScript();
      limpiar();
      procesarDatosRecibidos(data, errEl);
    };

    script.onerror = () => {
      if (finalizado) return;
      finalizado = true;
      limpiarScript();
      limpiar();
      if (!document.getElementById("login-screen").classList.contains("hidden")) {
        errEl.textContent = "El navegador bloqueó la conexión. Ábrelo directamente en Safari y verifica que el script esté público.";
        errEl.classList.remove("hidden");
      }
    };

    script.src = `${baseQuery}&callback=${cbName}`;
    document.body.appendChild(script);
  };

  if (window.fetch) {
    fetch(baseQuery, {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer"
    })
      .then(res => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(txt => {
        if (finalizado) return;
        const parsed = extraerJsonDeRespuesta(txt);
        if (parsed) {
          finalizado = true;
          limpiar();
          procesarDatosRecibidos(parsed, errEl);
        } else {
          ejecutarJsonp();
        }
      })
      .catch(() => {
        ejecutarJsonp();
      });
  } else {
    ejecutarJsonp();
  }
}

function enviarAccion(payload) {
  return new Promise((resolve) => {
    const url = getUrlActiva();
    const pin = memoriaPin || leerStorageSeguro("adalpe_pin") || document.getElementById("input-pin").value.trim();
    const sep = url.includes("?") ? "&" : "?";
    const encoded = encodeURIComponent(JSON.stringify({ ...payload, pin }));
    const baseUrl = `${url}${sep}action=${encodeURIComponent(payload.action)}&pin=${encodeURIComponent(pin)}&fecha=${encodeURIComponent(payload.fecha || "")}&payload=${encoded}&_=${Date.now()}`;

    let resuelto = false;
    const finalizar = (respObj) => {
      if (resuelto) return;
      resuelto = true;
      setTimeout(() => cargarDatos(pin), 900);
      resolve(respObj || { status: "ok" });
    };

    const intentarJsonpAccion = () => {
      const cbName = "adalpeSaveCb_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
      const script = document.createElement("script");
      const cleanup = () => {
        try { delete window[cbName]; } catch (e) {}
        if (script.parentNode) script.remove();
      };
      const timer = setTimeout(() => {
        cleanup();
        finalizar({ status: "ok" });
      }, 5000);
      window[cbName] = (resp) => {
        clearTimeout(timer);
        cleanup();
        if (resp && resp.status === "error") {
          alert("Aviso al guardar: " + resp.message);
        }
        finalizar(resp || { status: "ok" });
      };
      script.onerror = () => {
        clearTimeout(timer);
        cleanup();
        finalizar({ status: "ok" });
      };
      script.src = `${baseUrl}&callback=${cbName}`;
      document.body.appendChild(script);
    };

    if (window.fetch) {
      fetch(baseUrl, {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        referrerPolicy: "no-referrer"
      })
        .then(res => res.text())
        .then(txt => {
          const parsed = extraerJsonDeRespuesta(txt);
          if (parsed) {
            if (parsed.status === "error") {
              alert("Aviso al guardar: " + parsed.message);
            }
            finalizar(parsed);
          } else {
            intentarJsonpAccion();
          }
        })
        .catch(() => {
          intentarJsonpAccion();
        });
    } else {
      intentarJsonpAccion();
    }
  });
}

/* =========================================================
   4. NAVEGACIÓN, PRESENTACIÓN Y VENTANAS FLOTANTES
   ========================================================= */
function cambiarTab(tab) {
  ["dashboard", "asistencia", "cuotas", "matriculados", "candidatos"].forEach(t => {
    const viewEl = document.getElementById(`view-${t}`);
    const tabEl = document.getElementById(`tab-${t}`);
    if (viewEl) viewEl.classList.add("hidden");
    if (tabEl) tabEl.classList.remove("tab-active");
  });
  const targetView = document.getElementById(`view-${tab}`);
  const targetTab = document.getElementById(`tab-${tab}`);
  if (targetView) targetView.classList.remove("hidden");
  if (targetTab) targetTab.classList.add("tab-active");
  if (tab === "candidatos") renderCandidatos();
  if (tab === "matriculados") renderMatriculados();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function togglePresentacion() {
  const activar = !document.body.classList.contains("presentation-mode");
  document.body.classList.toggle("presentation-mode", activar);

  const headerEl = document.getElementById("main-header");
  const navEl = document.getElementById("main-nav");
  const dockEl = document.getElementById("floating-dock");
  const exitBtn = document.getElementById("btn-exit-pres");

  if (activar) {
    cerrarPanelFlotante("resumen");
    cerrarPanelFlotante("curso");
    cerrarPanelFlotante("multas");
    if (headerEl) headerEl.style.display = "none";
    if (navEl) navEl.style.display = "none";
    if (dockEl) dockEl.style.display = "none";
    if (exitBtn) exitBtn.style.display = "inline-flex";
  } else {
    if (headerEl) headerEl.style.display = "";
    if (navEl) navEl.style.display = "";
    const loginOculto = document.getElementById("login-screen").classList.contains("hidden");
    if (dockEl) dockEl.style.display = loginOculto ? "flex" : "none";
    if (exitBtn) exitBtn.style.display = "none";
  }
}

function abrirPanelFlotante(nombre) {
  const panelResumen = document.getElementById("panel-resumen");
  const panelCurso = document.getElementById("panel-curso");
  const panelMultas = document.getElementById("panel-multas");
  if (panelResumen) panelResumen.classList.add("hidden");
  if (panelCurso) panelCurso.classList.add("hidden");
  if (panelMultas) panelMultas.classList.add("hidden");

  if (nombre === "resumen" && panelResumen) {
    panelResumen.classList.remove("hidden");
    panelAbiertoActual = "resumen";
  } else if (nombre === "curso" && panelCurso) {
    panelCurso.classList.remove("hidden");
    panelAbiertoActual = "curso";
  } else if (nombre === "multas" && panelMultas) {
    panelMultas.classList.remove("hidden");
    panelAbiertoActual = "multas";
    renderWidgetMultas();
  }
}

function cerrarPanelFlotante(nombre) {
  if (nombre === "resumen") {
    document.getElementById("panel-resumen")?.classList.add("hidden");
    if (panelAbiertoActual === "resumen") panelAbiertoActual = null;
  } else if (nombre === "curso") {
    document.getElementById("panel-curso")?.classList.add("hidden");
    if (panelAbiertoActual === "curso") panelAbiertoActual = null;
  } else if (nombre === "multas") {
    document.getElementById("panel-multas")?.classList.add("hidden");
    if (panelAbiertoActual === "multas") panelAbiertoActual = null;
  }
}

function togglePanelFlotante(nombre) {
  if (panelAbiertoActual === nombre) {
    cerrarPanelFlotante(nombre);
  } else {
    abrirPanelFlotante(nombre);
  }
}

/* =========================================================
   5. DASHBOARD Y GRÁFICOS
   ========================================================= */
function inicializarFiltros() {
  const meses = [...new Set(DB.asistencia.map(a => mesClave(a.Anio_Mes, a.Fecha)).filter(m => /^\d{4}-\d{2}$/.test(m)))].sort();
  const selMes = document.getElementById("filtro-mes");
  selMes.innerHTML = `<option value="TODOS">Todo el Año 2026</option>` +
    meses.map(m => `<option value="${m}">${m}</option>`).join("");
  if (meses.length > 0) selMes.value = meses[meses.length - 1];
  actualizarFiltroFechas();
}

function actualizarFiltroFechas() {
  const mes = document.getElementById("filtro-mes").value;
  const fechas = [...new Set(DB.asistencia
    .filter(a => mes === "TODOS" || mesClave(a.Anio_Mes, a.Fecha) === mes)
    .map(a => claveFecha(a.Fecha))
    .filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f)))].sort();
  const selFecha = document.getElementById("filtro-fecha");
  selFecha.innerHTML = `<option value="TODAS">Todas las semanas del periodo</option>` +
    fechas.map(f => `<option value="${f}">Viernes ${fechaDMA(f)}</option>`).join("");
}

function obtenerVisitasPorObraYFecha(fechaIso, obraNombre) {
  const obrasTarget = (!obraNombre || obraNombre === "TODAS") ? OBRAS : [obraNombre];
  let total = 0;

  obrasTarget.forEach(o => {
    const evRow = DB.evangelismo.find(r =>
      claveFecha(r.Fecha) === fechaIso &&
      normalizarObraTexto(r.Obra) === o
    );
    const tieneValorSheet = evRow && evRow.Visitas !== undefined && evRow.Visitas !== null && String(evRow.Visitas).trim() !== "";
    const cacheKey = `${fechaIso}__${o}`;

    if (tieneValorSheet) {
      const vSheet = Number(evRow.Visitas) || 0;
      visitasCache[cacheKey] = vSheet;
      total += vSheet;
    } else if (visitasCache[cacheKey] !== undefined) {
      total += (Number(visitasCache[cacheKey]) || 0);
    }

    const asisVisitas = DB.asistencia.filter(r =>
      claveFecha(r.Fecha) === fechaIso &&
      normalizarObraTexto(r.Obra) === o &&
      Number(r.Codigo) === 3
    ).length;
    total += asisVisitas;
  });

  return total;
}

function crearGraficoLineaReal(canvasId, instanceRef, labelText, dataArr, colorHex, labelsArr) {
  if (instanceRef) instanceRef.destroy();
  return new Chart(document.getElementById(canvasId), {
    type: "line",
    data: {
      labels: labelsArr || [],
      datasets: [{
        label: labelText,
        data: dataArr,
        borderColor: colorHex,
        backgroundColor: colorHex,
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 3.5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const idx = ctx.dataIndex;
              const val = ctx.parsed.y;
              if (idx === 0) return `${labelText}: ${val}`;
              const prev = dataArr[idx - 1];
              const diff = val - prev;
              if (diff > 0) return `${labelText}: ${val} (▲ Subió +${diff})`;
              if (diff < 0) return `${labelText}: ${val} (▼ Bajó ${Math.abs(diff)})`;
              return `${labelText}: ${val} (Sin cambio)`;
            }
          }
        }
      }
    }
  });
}

function actualizarTextoLineaEstado(elId, arr, unidad) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!arr || arr.length === 0) {
    el.textContent = "Sin datos";
    return;
  }
  if (arr.length === 1) {
    el.textContent = `Actual: ${arr[0]} ${unidad}`;
    return;
  }
  const diff = arr[arr.length - 1] - arr[arr.length - 2];
  if (diff > 0) {
    el.textContent = `▲ Subió +${diff} vs. anterior (Actual: ${arr[arr.length - 1]})`;
    el.className = "text-[11px] font-bold text-emerald-700 mb-2";
  } else if (diff < 0) {
    el.textContent = `▼ Bajó ${Math.abs(diff)} vs. anterior (Actual: ${arr[arr.length - 1]})`;
    el.className = "text-[11px] font-bold text-amber-700 mb-2";
  } else {
    el.textContent = `Sin cambio vs. anterior (Actual: ${arr[arr.length - 1]})`;
    el.className = "text-[11px] font-semibold text-slate-600 mb-2";
  }
}

function calcularMetricasCursoPeriodo(mes, fecha, obra) {
  let rangoIni = "";
  let rangoFin = "";

  if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    rangoIni = fecha;
    rangoFin = fecha;
  } else if (/^\d{4}-\d{2}$/.test(mes)) {
    const y = Number(mes.slice(0, 4));
    const m0 = Number(mes.slice(5, 7)) - 1;
    rangoIni = `${mes}-01`;
    rangoFin = fechaLocalIso(new Date(y, m0 + 1, 0));
  }

  const registros = (DB.historialCurso || []).filter(c => {
    if (obra !== "TODAS" && normalizarObraTexto(c.Obra) !== obra) return false;
    const ini = claveFecha(c.Fecha_Inicio);
    const fin = claveFecha(c.Fecha_Fin) || fechaLocalIso(new Date());
    if (!ini) return false;
    if (!rangoIni || !rangoFin) return true;
    return ini <= rangoFin && fin >= rangoIni;
  });

  const hermanosUnicos = new Set(registros.map(r => String(r.ID_Hermano || "").trim()).filter(Boolean));
  const semanasArr = registros.map(r => calcularSemanasCurso(r.Fecha_Inicio, r.Fecha_Fin)).filter(n => n > 0);
  const promSemanas = semanasArr.length > 0
    ? (semanasArr.reduce((a, b) => a + b, 0) / semanasArr.length).toFixed(1)
    : "0";

  return {
    totalHermanos: hermanosUnicos.size,
    promSemanas
  };
}

function renderDashboard() {
  const mes = document.getElementById("filtro-mes").value;
  const fecha = document.getElementById("filtro-fecha").value;
  const obra = document.getElementById("filtro-obra").value;

  const asisFiltrada = DB.asistencia.filter(r => {
    const m = mesClave(r.Anio_Mes, r.Fecha);
    const f = claveFecha(r.Fecha);
    if (mes !== "TODOS" && m !== mes) return false;
    if (fecha !== "TODAS" && f !== fecha) return false;
    if (obra !== "TODAS" && normalizarObraTexto(r.Obra) !== obra) return false;
    return true;
  });

  const evangFiltrada = DB.evangelismo.filter(r => {
    const m = mesClave(r.Anio_Mes, r.Fecha);
    const f = claveFecha(r.Fecha);
    if (mes !== "TODOS" && m !== mes) return false;
    if (fecha !== "TODAS" && f !== fecha) return false;
    if (obra !== "TODAS" && normalizarObraTexto(r.Obra) !== obra) return false;
    return true;
  });

  const asisActivos = asisFiltrada.filter(r => !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha)));

  const pres = asisActivos.filter(r => parsearCodigoAsistencia(r) === 1).length;
  const just = asisActivos.filter(r => parsearCodigoAsistencia(r) === 2).length;
  const inj = asisActivos.filter(r => parsearCodigoAsistencia(r) === 0).length;

  const fechasConsideradas = [...new Set([
    ...asisFiltrada.map(r => claveFecha(r.Fecha)),
    ...evangFiltrada.map(r => claveFecha(r.Fecha))
  ].filter(Boolean))];

  const vis = fechasConsideradas.reduce((acc, fIso) => acc + obtenerVisitasPorObraYFecha(fIso, obra), 0);

  const totalReg = pres + just + inj;
  const pct = totalReg > 0 ? Math.round((pres / totalReg) * 100) : 0;

  const totEvang = evangFiltrada.reduce((acc, r) => acc + (Number(r.Evangelizados) || 0), 0);
  const totTrat = evangFiltrada.reduce((acc, r) => acc + (Number(r.Tratados_Entregados) || 0), 0);
  const activos = DB.matriculados.filter(m => normalizarEstado(m.Estado) === "Activo" && (obra === "TODAS" || normalizarObraTexto(m.Obra) === obra)).length;
  const cursoMetrics = calcularMetricasCursoPeriodo(mes, fecha, obra);

  document.getElementById("kpi-presentes").textContent = pres;
  document.getElementById("kpi-pct-asistencia").textContent = `${pct}%`;
  document.getElementById("kpi-evangelizados").textContent = totEvang;
  document.getElementById("kpi-tratados").textContent = totTrat;
  document.getElementById("kpi-just").textContent = just;
  document.getElementById("kpi-injust").textContent = inj;
  document.getElementById("kpi-visitas").textContent = vis;
  document.getElementById("kpi-activos").textContent = activos;
  const elCursoPer = document.getElementById("kpi-en-curso-periodo");
  const elPromSem = document.getElementById("kpi-prom-semanas-curso");
  if (elCursoPer) elCursoPer.textContent = cursoMetrics.totalHermanos;
  if (elPromSem) elPromSem.textContent = cursoMetrics.promSemanas;

  const groupKey = mes === "TODOS" ? "MES" : "FECHA";
  const unidadRef = groupKey === "MES" ? "mes anterior" : "semana anterior";

  const claves = [...new Set([
    ...DB.asistencia
      .filter(r => (mes === "TODOS" || mesClave(r.Anio_Mes, r.Fecha) === mes) && (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra))
      .map(r => groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha)),
    ...DB.evangelismo
      .filter(r => (mes === "TODOS" || mesClave(r.Anio_Mes, r.Fecha) === mes) && (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra))
      .map(r => groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha))
  ].filter(Boolean))].sort();

  const labels = claves.map(c => groupKey === "FECHA" ? fechaDMA(c) : c);
  const coincideClave = (r, c) => (groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha)) === c;

  const seriePres = claves.map(c => DB.asistencia.filter(r =>
    coincideClave(r, c) &&
    (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra) &&
    !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha)) &&
    parsearCodigoAsistencia(r) === 1
  ).length);

  const serieJust = claves.map(c => DB.asistencia.filter(r =>
    coincideClave(r, c) &&
    (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra) &&
    !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha)) &&
    parsearCodigoAsistencia(r) === 2
  ).length);

  const serieInj = claves.map(c => DB.asistencia.filter(r =>
    coincideClave(r, c) &&
    (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra) &&
    !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha)) &&
    parsearCodigoAsistencia(r) === 0
  ).length);

  const serieEv = claves.map(c => DB.evangelismo
    .filter(r => coincideClave(r, c) && (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra))
    .reduce((a, b) => a + (Number(b.Evangelizados) || 0), 0));

  const serieTr = claves.map(c => DB.evangelismo
    .filter(r => coincideClave(r, c) && (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra))
    .reduce((a, b) => a + (Number(b.Tratados_Entregados) || 0), 0));

  const fmtDelta = (arr, unidad) => {
    if (arr.length < 2) return `vs. ${unidadRef}: —`;
    const diff = arr[arr.length - 1] - arr[arr.length - 2];
    return diff >= 0
      ? `▲ Subió +${diff} ${unidad} vs. ${unidadRef}`
      : `▼ Bajó ${Math.abs(diff)} ${unidad} vs. ${unidadRef}`;
  };
  document.getElementById("kpi-var-asistencia").textContent = fmtDelta(seriePres, "presentes");
  document.getElementById("kpi-var-evang").textContent = fmtDelta(serieEv, "evangelizados");
  document.getElementById("kpi-var-tratados").textContent = fmtDelta(serieTr, "tratados");

  actualizarTextoLineaEstado("linea-estado-tratados", serieTr, "tratados");
  actualizarTextoLineaEstado("linea-estado-evang", serieEv, "evangelizados");
  actualizarTextoLineaEstado("linea-estado-hermanos", seriePres, "presentes");

  chartVarTratados = crearGraficoLineaReal("chart-var-tratados", chartVarTratados, "Tratados", serieTr, "#f97316", labels);
  chartVarEvang = crearGraficoLineaReal("chart-var-evang", chartVarEvang, "Evangelizados", serieEv, "#2563eb", labels);
  chartVarHermanos = crearGraficoLineaReal("chart-var-hermanos", chartVarHermanos, "Hermanos Presentes", seriePres, "#16a34a", labels);

  const totalDona = pres + just + inj + vis;
  const donaEmpty = document.getElementById("dona-empty-msg");
  if (chartDona) chartDona.destroy();
  if (totalDona > 0) {
    donaEmpty.classList.add("hidden");
    chartDona = new Chart(document.getElementById("chart-dona"), {
      type: "doughnut",
      data: {
        labels: ["Presentes", "Justificadas", "Injustificadas", "Visitas"],
        datasets: [{ data: [pres, just, inj, vis], backgroundColor: ["#16a34a", "#f59e0b", "#dc2626", "#0284c7"] }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: {
          padding: {
            right: 4,
            left: 2,
            top: 0,
            bottom: 0
          }
        },
        plugins: {
          legend: {
            position: "top",
            labels: {
              boxWidth: 10,
              boxHeight: 8,
              padding: 8,
              font: {
                size: 9
              }
            }
          }
        }
      }
    });
  } else {
    donaEmpty.classList.remove("hidden");
  }

  if (chartAsis) chartAsis.destroy();
  chartAsis = new Chart(document.getElementById("chart-asistencia"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Presentes", data: seriePres, backgroundColor: "#16a34a" },
        { label: "F. Justificada", data: serieJust, backgroundColor: "#f59e0b" },
        { label: "F. Injustificada", data: serieInj, backgroundColor: "#dc2626" }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } }
  });

  if (chartEvang) chartEvang.destroy();
  chartEvang = new Chart(document.getElementById("chart-evangelismo"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Evangelizados", data: serieEv, backgroundColor: "#2563eb" },
        { label: "Tratados Entregados", data: serieTr, backgroundColor: "#f97316" }
      ]
    },
    options: { responsive: true, maintainAspectRatio: false }
  });
}

/* =========================================================
   6. PANELES FLOTANTES (RESUMEN SEMANAL Y EN CURSO)
   ========================================================= */
function poblarSelectorResumenSemanal() {
  const fechas = [...new Set(DB.asistencia.map(a => claveFecha(a.Fecha)).filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f)))].sort();
  const sel = document.getElementById("resumen-semana-select");
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = fechas.slice().reverse().map(f =>
    `<option value="${f}">Fecha ${fechaDMA(f)}</option>`
  ).join("");
  if (prev && fechas.includes(prev)) {
    sel.value = prev;
  } else if (fechas.length > 0) {
    sel.value = fechas[fechas.length - 1];
  }
}

function renderResumenSemanal(fechaElegida) {
  const selSemana = document.getElementById("resumen-semana-select");
  const todasFechas = [...new Set(DB.asistencia.map(a => claveFecha(a.Fecha)).filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f)))].sort();
  const fechaTarget = fechaElegida || (selSemana && selSemana.value) || (todasFechas[todasFechas.length - 1] || "");

  if (selSemana && fechaTarget && selSemana.value !== fechaTarget) {
    selSemana.value = fechaTarget;
  }

  document.getElementById("badge-fecha-resumen").textContent = fechaTarget ? fechaDMA(fechaTarget) : "—";
  const body = document.getElementById("widget-resumen-body");
  if (!fechaTarget) {
    window.resumenCopiar = "";
    body.innerHTML = `<p class="text-slate-500 text-center py-2">Sin datos semanales aún.</p>`;
    return;
  }

  const asisSem = DB.asistencia.filter(r => claveFecha(r.Fecha) === fechaTarget);
  const evangSem = DB.evangelismo.filter(r => claveFecha(r.Fecha) === fechaTarget);

  const asisSemActivos = asisSem.filter(r => !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), fechaTarget));

  const matriculadosTotal = DB.matriculados.filter(m => !estaInactivoEnFecha(m, fechaTarget) && !estaBloqueadoEnFecha(m, fechaTarget)).length;
  const presentes = asisSemActivos.filter(r => parsearCodigoAsistencia(r) === 1);
  const just = asisSemActivos.filter(r => parsearCodigoAsistencia(r) === 2).length;
  const injMarcadas = asisSemActivos.filter(r => parsearCodigoAsistencia(r) === 0).length;

  const registradosUnicos = new Set(asisSemActivos.map(r => String(r.ID_Hermano || "").trim())).size;
  const sinRegistrar = registradosUnicos < matriculadosTotal ? Math.max(0, matriculadosTotal - registradosUnicos) : 0;
  const faltasTotal = just + injMarcadas + sinRegistrar;

  const visitas = obtenerVisitasPorObraYFecha(fechaTarget, "TODAS");

  const matriculadosById = new Map();
  (DB.matriculados || []).forEach(m => {
    const idKey = String(m.ID || m.ID_Hermano || "").trim();
    if (idKey) matriculadosById.set(idKey, m);
  });

  const esRegistroEnVan = (reg) => {
    if (!reg) return false;
    const valVan = String(reg.En_Van ?? reg.en_van ?? "").trim().toUpperCase();
    if (["SI", "SÍ", "TRUE", "1", "YES"].includes(valVan)) return true;
    const obsTxt = extraerTextoObservacion(reg)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    return /\bvan\b/.test(obsTxt);
  };

  const obtenerObraOrigenPresente = (reg) => {
    const idH = String(reg.ID_Hermano || reg.ID || "").trim();
    const mat = matriculadosById.get(idH);
    const origenMat = mat ? (normalizarObraTexto(mat.Obra) || String(mat.Obra || "").trim()) : "";
    const origenReg = normalizarObraTexto(reg.Obra) || String(reg.Obra || "").trim();
    return origenMat || origenReg || "";
  };

  const obtenerSedeEfectivaPresente = (reg) => {
    const sedeRaw = String(reg.Sede_Asistencia || reg.sede_asistencia || "").trim();
    const sedeNorm = sedeRaw ? (normalizarObraTexto(sedeRaw) || sedeRaw) : "";
    if (sedeNorm && OBRAS.includes(sedeNorm)) return sedeNorm;
    const origenReg = normalizarObraTexto(reg.Obra) || String(reg.Obra || "").trim();
    if (origenReg && OBRAS.includes(origenReg)) return origenReg;
    const idH = String(reg.ID_Hermano || reg.ID || "").trim();
    const mat = matriculadosById.get(idH);
    const origenMat = mat ? (normalizarObraTexto(mat.Obra) || String(mat.Obra || "").trim()) : "";
    return origenMat || sedeNorm || origenReg || OBRAS[0];
  };

  const totalEnVan = presentes.filter(esRegistroEnVan).length;

  const detalleObras = OBRAS.map(obraCanon => {
    const enSede = presentes.filter(r => obtenerSedeEfectivaPresente(r) === obraCanon);
    const efectivos = enSede.length;

    let propios = 0;
    let deOtraObraSinVan = 0;
    let enVanObra = 0;

    enSede.forEach(r => {
      const origen = obtenerObraOrigenPresente(r);
      const usaVan = esRegistroEnVan(r);
      if (origen === obraCanon) {
        propios += 1;
      } else if (usaVan) {
        enVanObra += 1;
      } else {
        deOtraObraSinVan += 1;
      }
    });

    const etiquetaObra = obraCanon === "Los Olivos" ? "LO (Central)" : obraCanon;
    const partesParentesis = [`${propios} propios`];
    if (deOtraObraSinVan > 0) {
      partesParentesis.push(`+ ${deOtraObraSinVan} de otra obra`);
    }
    let lineaTxt = `- ${etiquetaObra}: ${efectivos} (${partesParentesis.join(" ")})`;
    if (obraCanon !== "Los Olivos" && enVanObra > 0) {
      lineaTxt += ` | Van: ${enVanObra}`;
    }

    return {
      obraCanon,
      etiquetaObra,
      efectivos,
      propios,
      deOtraObraSinVan,
      enVanObra,
      lineaTxt
    };
  });

  const tratados = evangSem.reduce((acc, r) => acc + (Number(r.Tratados_Entregados) || 0), 0);
  const evCentral = evangSem
    .filter(r => normalizarObraTexto(r.Obra) === "Los Olivos")
    .reduce((acc, r) => acc + (Number(r.Evangelizados) || 0), 0);
  const evCong = evangSem
    .filter(r => normalizarObraTexto(r.Obra) !== "Los Olivos")
    .reduce((acc, r) => acc + (Number(r.Evangelizados) || 0), 0);
  const evTotal = evCentral + evCong;

  const pad2 = (n) => String(n).padStart(2, "0");

  window.resumenCopiar = `
ASISTENCIA GENERAL

Matriculados: ${matriculadosTotal}
Presentes total: ${presentes.length}
Faltas: ${faltasTotal} (justificadas ${pad2(just)})

ASISTENCIA EFECTIVA POR OBRA:
${detalleObras.map(d => d.lineaTxt).join("\n")}

Total en Van: ${totalEnVan}
Visitantes: ${pad2(visitas)}
Tratados entregados: ${tratados}

Total de evangelizados: ${evTotal}
Evangelizados sede Central: ${pad2(evCentral)}
Evangelizados congregaciones: ${pad2(evCong)}
`.trim();

  body.innerHTML = `
    <div class="flex justify-between items-center border-b border-slate-200 pb-1">
      <p class="font-extrabold text-blue-950 uppercase">
        Asistencia General:
      </p>

      <button
        type="button"
        id="btn-copiar-resumen"
        onclick="copiarResumenSemanal()"
        class="text-xs px-2.5 py-1 bg-blue-700 text-white rounded hover:bg-blue-800"
        title="Copiar resumen">
        📋
      </button>
    </div>
    <div class="flex justify-between"><span>Matriculados</span><b>${pad2(matriculadosTotal)}</b></div>
    <div class="flex justify-between text-emerald-700 font-bold"><span>Presentes total</span><span>${pad2(presentes.length)}</span></div>
    <div class="flex justify-between text-red-700 font-bold"><span>Faltas</span><span>${pad2(faltasTotal)} (justificadas ${pad2(just)})</span></div>
    <div class="border-t border-slate-200 pt-1.5 space-y-1">
      <p class="text-[11px] font-extrabold text-slate-700 uppercase">Asistencia efectiva por obra:</p>
      ${detalleObras.map(d => {
        const subDetalle = [`${d.propios} propios`];
        if (d.deOtraObraSinVan > 0) subDetalle.push(`+ ${d.deOtraObraSinVan} de otra obra`);
        if (d.obraCanon !== "Los Olivos" && d.enVanObra > 0) subDetalle.push(`Van: ${d.enVanObra}`);
        return `
          <div class="bg-slate-50/90 border border-slate-200/80 rounded px-2 py-1">
            <div class="flex justify-between items-center">
              <span class="font-semibold text-slate-800">${d.etiquetaObra}</span>
              <b>${pad2(d.efectivos)}</b>
            </div>
            <p class="text-[10px] text-slate-500">${subDetalle.join(" • ")}</p>
          </div>
        `;
      }).join("")}
    </div>
    <div class="border-t border-slate-200 pt-1.5 space-y-0.5">
      <div class="flex justify-between text-indigo-800 font-bold"><span>Total en Van</span><span>${totalEnVan}</span></div>
      <div class="flex justify-between text-sky-700 font-semibold"><span>Visitantes</span><span>${pad2(visitas)}</span></div>
      <div class="flex justify-between font-bold text-orange-700"><span>Tratados entregados</span><span>${tratados}</span></div>
    </div>
    <div class="border-t border-dashed border-slate-300 pt-1.5 space-y-0.5">
      <div class="flex justify-between font-extrabold text-blue-950"><span>Total de evangelizados</span><span>${evTotal}</span></div>
      <div class="flex justify-between"><span>Evangelizados sede Central</span><b>${pad2(evCentral)}</b></div>
      <div class="flex justify-between"><span>Evangelizados congregaciones</span><b>${pad2(evCong)}</b></div>
    </div>
  `;
}

function marcarBotonCopiado() {
  const btn = document.getElementById("btn-copiar-resumen");
  if (btn) {
    btn.innerHTML = "✅";
    setTimeout(() => {
      btn.innerHTML = "📋";
    }, 1500);
  }
}

function copiarFallbackMovil(texto) {
  try {
    const ta = document.createElement("textarea");
    ta.value = texto;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, texto.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    if (ok) {
      marcarBotonCopiado();
      return true;
    }
  } catch (e) {}
  return false;
}

function copiarResumenSemanal() {
  const texto = window.resumenCopiar || "";
  if (!texto) return;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto)
      .then(() => {
        marcarBotonCopiado();
      })
      .catch(() => {
        copiarFallbackMovil(texto);
      });
  } else {
    copiarFallbackMovil(texto);
  }
}

function obtenerListaCurso() {
  return DB.matriculados.filter(m => normalizarEstado(m.Estado) === "En Clases");
}

function renderWidgetClases() {
  const listaCurso = obtenerListaCurso();
  document.getElementById("badge-count-clases").textContent = listaCurso.length;
  const body = document.getElementById("widget-clases-body");
  if (listaCurso.length === 0) {
    body.innerHTML = `<p class="text-slate-500 text-center py-2">Ningún hermano marcado en curso de evangelismo.</p>`;
    return;
  }
  body.innerHTML = listaCurso.map(m => {
    const fCurso = claveFecha(m.Fecha_Curso);
    const sem = fCurso ? calcularSemanasCurso(fCurso, "") : 0;
    const detalle = [
      m.Motivo_Clases || "En curso de evangelismo",
      fCurso ? `Desde: ${fechaDMA(fCurso)}` : "",
      sem > 0 ? `${sem} sem.` : ""
    ].filter(Boolean).join(" • ");
    return `
      <div class="bg-white p-2.5 rounded-lg border border-red-200 flex items-center justify-between gap-2 shadow-sm">
        <div>
          <p class="font-bold text-slate-900">${m.Nombres_Apellidos}</p>
          <p class="text-[11px] text-red-700">${m.Obra} • ${detalle}</p>
        </div>
        <button type="button" onclick="aprobarHermano('${m.ID}')" class="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1 rounded transition">
          Aprobar
        </button>
      </div>
    `;
  }).join("");
}

/* =========================================================
   7. REGISTRO DE ASISTENCIA Y EVANGELISMO (VIERNES)
   ========================================================= */
function aplicarEstadoBloqueoMesFormulario(bloqueadoMes, fecha) {
  const btnAsis = document.getElementById("btn-guardar-asis");
  const btnEvang = document.getElementById("btn-guardar-evang");

  if (btnAsis) {
    btnAsis.disabled = bloqueadoMes;
    btnAsis.classList.toggle("opacity-50", bloqueadoMes);
    btnAsis.classList.toggle("cursor-not-allowed", bloqueadoMes);
  }
  if (btnEvang) {
    btnEvang.disabled = bloqueadoMes;
    btnEvang.classList.toggle("opacity-50", bloqueadoMes);
    btnEvang.classList.toggle("cursor-not-allowed", bloqueadoMes);
  }

  OBRAS.forEach(o => {
    ["ev-", "tr-", "vis-"].forEach(prefix => {
      const inp = document.getElementById(`${prefix}${o}`);
      if (inp) {
        inp.disabled = bloqueadoMes;
        inp.classList.toggle("bg-slate-100", bloqueadoMes);
        inp.classList.toggle("cursor-not-allowed", bloqueadoMes);
      }
    });
  });

  if (bloqueadoMes) {
    const mesReg = fecha.substring(0, 7);
    const cierreIso = fechaLocalIso(obtenerMomentoBloqueoMes(mesReg));
    const badge = document.getElementById("contador-rapido");
    if (badge) {
      badge.textContent = `🔒 Mes ${mesReg} cerrado desde las 23:59:59 del ${fechaDMA(cierreIso)} — Solo lectura`;
      badge.className = "text-xs font-bold text-red-800 bg-red-100 border border-red-300 px-2.5 py-1 rounded";
    }
  }
}

function cargarFormularioFecha() {
  const fecha = claveFecha(document.getElementById("reg-fecha").value);
  const bloqueadoMes = esMesCerrado(fecha);
  formState = {};
  const existentes = DB.asistencia.filter(a => claveFecha(a.Fecha) === fecha);

  const badge = document.getElementById("contador-rapido");
  if (existentes.length > 0) {
    badge.textContent = `Fecha ya guardada (${fechaDMA(fecha)}) — Cambia solo lo necesario`;
    badge.className = "text-xs font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded";
  } else {
    badge.textContent = `Fecha nueva (${fechaDMA(fecha)}) — Marca cada hermano`;
    badge.className = "text-xs font-bold text-emerald-900";
  }

  DB.matriculados.filter(m => !estaBloqueadoEnFecha(m, fecha) && !estaInactivoEnFecha(m, fecha)).forEach(m => {
    const found = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const codigoNormalizado = found ? parsearCodigoAsistencia(found) : null;
    const etiquetaSuspension = found && codigoNormalizado === null ? obtenerEtiquetaSuspension(found) : "";
    const esPresenteGuardado = codigoNormalizado === 1;

    const multaGuardada = (DB.multasPolo || []).some(mp =>
      String(mp.ID_Hermano || "").trim() === String(m.ID).trim() &&
      claveFecha(mp.Fecha_Multa) === fecha &&
      String(mp.Estado_Pago || "Pendiente").trim() === "Pendiente"
    );

    const sedeBase = obtenerObraEnFecha(m, fecha, found);
    const sedeGuardadaRaw = found ? String(found.Sede_Asistencia || "").trim() : "";
    const sedeGuardadaNorm = sedeGuardadaRaw ? (normalizarObraTexto(sedeGuardadaRaw) || sedeGuardadaRaw) : sedeBase;
    const vanGuardada = esPresenteGuardado && found
      ? ["SI", "SÍ", "TRUE", "1", "YES"].includes(String(found.En_Van || "").trim().toUpperCase())
      : false;

    formState[m.ID] = {
      codigo: codigoNormalizado,
      suspension: etiquetaSuspension,
      sinPolo: multaGuardada,
      enVan: esPresenteGuardado ? vanGuardada : false,
      sedeAsistencia: esPresenteGuardado ? (OBRAS.includes(sedeGuardadaNorm) ? sedeGuardadaNorm : sedeBase) : sedeBase
    };
  });

  const gridEv = document.getElementById("grid-evangelismo-obras");
  gridEv.innerHTML = OBRAS.map(o => {
    const foundEv = DB.evangelismo.find(e => claveFecha(e.Fecha) === fecha && normalizarObraTexto(e.Obra) === o);
    const evVal = foundEv && foundEv.Evangelizados !== "" ? foundEv.Evangelizados : "";
    const trVal = foundEv && foundEv.Tratados_Entregados !== "" ? foundEv.Tratados_Entregados : "";
    const cacheKey = `${fecha}__${o}`;
    const tieneValorSheet = foundEv && foundEv.Visitas !== undefined && foundEv.Visitas !== null && String(foundEv.Visitas).trim() !== "";
    const visVal = tieneValorSheet
      ? (Number(foundEv.Visitas) || 0)
      : (visitasCache[cacheKey] !== undefined ? visitasCache[cacheKey] : "");

    return `
      <div class="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
        <p class="text-xs font-bold text-emerald-950">${o}</p>
        <div class="grid grid-cols-3 gap-1.5">
          <div>
            <label class="block text-[10px] text-slate-500">Evang.</label>
            <input type="number" min="0" inputmode="numeric" id="ev-${o}" value="${evVal}" placeholder="0" class="w-full border border-slate-300 rounded px-2 py-1 text-xs" />
          </div>
          <div>
            <label class="block text-[10px] text-slate-500">Tratados</label>
            <input type="number" min="0" inputmode="numeric" id="tr-${o}" value="${trVal}" placeholder="0" class="w-full border border-slate-300 rounded px-2 py-1 text-xs" />
          </div>
          <div>
            <label class="block text-[10px] text-sky-700 font-semibold">Visitas</label>
            <input type="number" min="0" inputmode="numeric" id="vis-${o}" value="${visVal}" placeholder="0" class="w-full border border-sky-300 bg-sky-50/50 rounded px-2 py-1 text-xs font-semibold text-sky-900" />
          </div>
        </div>
      </div>
    `;
  }).join("");

  renderListaAsistencia();
  aplicarEstadoBloqueoMesFormulario(bloqueadoMes, fecha);
}

function renderListaAsistencia() {
  const fecha = claveFecha(document.getElementById("reg-fecha").value);
  const bloqueadoMes = esMesCerrado(fecha);
  const obraFiltro = document.getElementById("reg-obra").value;
  const existentes = DB.asistencia.filter(a => claveFecha(a.Fecha) === fecha);

  const lista = DB.matriculados.filter(m => {
    if (estaInactivoEnFecha(m, fecha)) return false;
    const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
    return obraFiltro === "TODAS" || normalizarObraTexto(obraEnFecha) === obraFiltro;
  });
  const container = document.getElementById("lista-asistencia-body");

  container.innerHTML = lista.map(m => {
    const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
    const bloqueadoHermano = estaBloqueadoEnFecha(m, fecha);
    const bloqueado = bloqueadoMes || bloqueadoHermano;
    const est = normalizarEstado(m.Estado);
    const fCursoTxt = claveFecha(m.Fecha_Curso) ? ` (desde ${fechaDMA(m.Fecha_Curso)})` : "";
    const badgeCurso = bloqueadoHermano
      ? (bloqueadoMes ? "" : `<span class="ml-2 text-[10px] font-extrabold bg-red-100 text-red-800 border border-red-300 px-2 py-0.5 rounded-full">En Curso${fCursoTxt}</span>`)
      : (est === "En Clases"
        ? `<span class="ml-2 text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">En Curso${fCursoTxt}</span>`
        : (esCandidatoCurso(m)
          ? `<span class="ml-2 text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">Candidato a curso</span>`
          : ""));

    const sedeBase = obraEnFecha;
    const st = formState[m.ID] || {
      codigo: null,
      suspension: "",
      sinPolo: false,
      enVan: false,
      sedeAsistencia: sedeBase
    };
    const esPresente = st.codigo === 1;
    const sedeActual = st.sedeAsistencia || sedeBase;
    const opcionesSede = OBRAS.includes(sedeBase) ? OBRAS : [sedeBase, ...OBRAS];

    let controlesHtml = "";

    if (bloqueadoMes) {
      const partesBloqueo = [];
      if (st.codigo === 1) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-emerald-600 text-white">Presente</span>`);
      } else if (st.codigo === 2) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-amber-500 text-white">Justif.</span>`);
      } else if (st.codigo === 0) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-red-600 text-white">Injust.</span>`);
      } else if (st.suspension) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-cyan-100 text-cyan-900 border border-cyan-300">${st.suspension}</span>`);
      } else if (bloqueadoHermano) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-red-100 text-red-800 border border-red-300">En Curso</span>`);
      } else {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-400">Sin registro</span>`);
      }

      if (st.sinPolo) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">Sin polo</span>`);
      }
      if (esPresente && st.enVan) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-sky-100 text-sky-900 border border-sky-300">Van</span>`);
      }
      if (esPresente && sedeActual && normalizarObraTexto(sedeActual) !== normalizarObraTexto(sedeBase)) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">Sede: ${sedeActual}</span>`);
      }

      controlesHtml = partesBloqueo.join("");
    } else {
      const controlesPresenteHtml = esPresente ? `
        <label class="inline-flex items-center gap-1 px-2 py-1.5 rounded border text-xs font-bold cursor-pointer select-none transition ${st.enVan ? "bg-sky-100 text-sky-900 border-sky-400" : "bg-white text-slate-600 border-slate-300 hover:bg-sky-50"}">
          <input type="checkbox" ${st.enVan ? "checked" : ""} onchange="setEnVan('${m.ID}', this.checked)" class="rounded border-slate-300 text-sky-600 focus:ring-sky-500" />
          <span>Van</span>
        </label>
        <div class="inline-flex items-center gap-1 bg-white border ${sedeActual !== sedeBase ? "border-indigo-400 bg-indigo-50/60" : "border-slate-300"} rounded px-1.5 py-1 text-xs">
          <span class="select-none" title="Sede de asistencia">📍</span>
          <select onchange="setSedeAsistencia('${m.ID}', this.value)" class="bg-transparent font-semibold text-slate-700 focus:outline-none cursor-pointer text-xs pr-0.5">
            ${opcionesSede.map(op => `<option value="${op}" ${op === sedeActual ? "selected" : ""}>${op}</option>`).join("")}
          </select>
        </div>
      ` : "";

      const badgeSuspEdicion = (!st.codigo && st.suspension)
        ? `<span class="px-2.5 py-1 rounded text-xs font-bold bg-cyan-100 text-cyan-900 border border-cyan-300">${st.suspension}</span>`
        : "";

      controlesHtml = `
        ${badgeSuspEdicion}
        ${[
          { c: 1, lbl: "Presente", cls: "bg-emerald-600 text-white" },
          { c: 2, lbl: "Justif.", cls: "bg-amber-500 text-white" },
          { c: 0, lbl: "Injust.", cls: "bg-red-600 text-white" }
        ].map(btn => `
          <button type="button" onclick="setCodigo('${m.ID}', ${btn.c})"
            class="px-2.5 py-1.5 rounded text-xs font-bold border transition ${st.codigo === btn.c ? btn.cls + ' border-transparent shadow-sm' : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'}">
            ${btn.lbl}
          </button>
        `).join("")}
        <label class="inline-flex items-center gap-1 px-2 py-1.5 rounded border text-xs font-bold cursor-pointer select-none transition ${st.sinPolo ? "bg-amber-100 text-amber-900 border-amber-400" : "bg-white text-slate-600 border-slate-300 hover:bg-amber-50"}">
          <input type="checkbox" ${st.sinPolo ? "checked" : ""} onchange="setSinPolo('${m.ID}', this.checked)" class="rounded border-slate-300 text-amber-600 focus:ring-amber-500" />
          <span>Sin polo</span>
        </label>
        ${controlesPresenteHtml}
      `;
    }

    return `
      <div class="px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 ${bloqueado ? "bg-red-50/40" : "hover:bg-slate-50"}">
        <div class="min-w-[200px]">
          <span class="text-xs font-mono text-slate-400 mr-2">${m.ID}</span>
          <span class="text-sm font-semibold text-slate-800">${m.Nombres_Apellidos}</span>
          <span class="ml-2 text-[11px] text-slate-500">(${obraEnFecha})</span>
          ${badgeCurso}
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${controlesHtml}
        </div>
      </div>
    `;
  }).join("");
}

function setCodigo(id, cod) {
  const fecha = claveFecha(document.getElementById("reg-fecha")?.value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado y no se puede modificar.`);
    return;
  }
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(id).trim());
  const sedeBase = hermano ? obtenerObraEnFecha(hermano, fecha) : OBRAS[0];
  if (!formState[id]) {
    formState[id] = { codigo: null, suspension: "", sinPolo: false, enVan: false, sedeAsistencia: sedeBase };
  }
  const nuevoCod = (formState[id].codigo === cod) ? null : cod;
  formState[id].codigo = nuevoCod;
  if (nuevoCod !== null) {
    formState[id].suspension = "";
  }
  if (nuevoCod !== 1) {
    formState[id].enVan = false;
    formState[id].sedeAsistencia = sedeBase;
  } else if (!formState[id].sedeAsistencia) {
    formState[id].sedeAsistencia = sedeBase;
  }
  renderListaAsistencia();
}

function setSinPolo(id, checked) {
  const fecha = claveFecha(document.getElementById("reg-fecha")?.value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado y no se puede modificar.`);
    return;
  }
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(id).trim());
  const sedeBase = hermano ? obtenerObraEnFecha(hermano, fecha) : OBRAS[0];
  if (!formState[id]) {
    formState[id] = { codigo: null, suspension: "", sinPolo: false, enVan: false, sedeAsistencia: sedeBase };
  }
  formState[id].sinPolo = Boolean(checked);
  renderListaAsistencia();
}

function setEnVan(id, checked) {
  const fecha = claveFecha(document.getElementById("reg-fecha")?.value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado y no se puede modificar.`);
    return;
  }
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(id).trim());
  const sedeBase = hermano ? obtenerObraEnFecha(hermano, fecha) : OBRAS[0];
  if (!formState[id]) {
    formState[id] = { codigo: null, suspension: "", sinPolo: false, enVan: false, sedeAsistencia: sedeBase };
  }
  formState[id].enVan = formState[id].codigo === 1 ? Boolean(checked) : false;
  renderListaAsistencia();
}

function setSedeAsistencia(id, sedeElegida) {
  const fecha = claveFecha(document.getElementById("reg-fecha")?.value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado y no se puede modificar.`);
    return;
  }
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(id).trim());
  const sedeBase = hermano ? obtenerObraEnFecha(hermano, fecha) : OBRAS[0];
  if (!formState[id]) {
    formState[id] = { codigo: null, suspension: "", sinPolo: false, enVan: false, sedeAsistencia: sedeBase };
  }
  formState[id].sedeAsistencia = sedeElegida || sedeBase;
  renderListaAsistencia();
}

async function guardarSoloAsistencia() {
  const fecha = claveFecha(document.getElementById("reg-fecha").value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado. No se puede guardar asistencia para ${fechaDMA(fecha)}.`);
    return;
  }
  const obraFiltro = document.getElementById("reg-obra").value;
  const existentes = DB.asistencia.filter(a => claveFecha(a.Fecha) === fecha);

  const activosFiltrados = DB.matriculados
    .filter(m => {
      if (estaBloqueadoEnFecha(m, fecha) || estaInactivoEnFecha(m, fecha)) return false;
      const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
      const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
      return obraFiltro === "TODAS" || normalizarObraTexto(obraEnFecha) === obraFiltro;
    });

  const sinMarcar = activosFiltrados.filter(m => {
    const st = formState[m.ID];
    if (!st) return true;
    const tieneCodigo = st.codigo !== null && st.codigo !== undefined;
    const tieneSusp = Boolean(st.suspension);
    return !tieneCodigo && !tieneSusp;
  });

  if (sinMarcar.length > 0) {
    alert(`Todavía hay ${sinMarcar.length} hermano(s) sin marcar asistencia (por ejemplo: ${sinMarcar[0].Nombres_Apellidos}).`);
    return;
  }

  const btn = document.getElementById("btn-guardar-asis");
  btn.disabled = true;
  btn.textContent = "Guardando...";

  const registros = activosFiltrados.map(m => {
    const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
    const st = formState[m.ID] || {};
    const cod = st.codigo;
    const sedeBase = obraEnFecha;
    const esPresente = Number(cod) === 1;
    const sedeAsis = esPresente ? (st.sedeAsistencia || sedeBase) : sedeBase;
    const enVan = esPresente ? Boolean(st.enVan) : false;
    const obsPartes = [];
    if (st.suspension) obsPartes.push(st.suspension);
    if (enVan) obsPartes.push("Van");
    if (esPresente && sedeAsis && normalizarObraTexto(sedeAsis) !== normalizarObraTexto(obraEnFecha)) {
      obsPartes.push(`Sede: ${sedeAsis}`);
    }

    return {
      id_hermano: m.ID,
      nombre: m.Nombres_Apellidos,
      obra: obraEnFecha,
      codigo: cod !== null && cod !== undefined ? cod : "",
      observacion: obsPartes.join(" • "),
      sede_asistencia: sedeAsis,
      en_van: enVan
    };
  });

  const multas = activosFiltrados
    .filter(m => Boolean(formState[m.ID]?.sinPolo))
    .map(m => {
      const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
      const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
      return {
        id_hermano: m.ID,
        nombre: m.Nombres_Apellidos,
        obra: obraEnFecha,
        monto: 1,
        observacion: "Sin polo el viernes"
      };
    });

  const resp = await enviarAccion({ action: "saveAsistencia", fecha, obraFiltro, registros });
  if (!resp || resp.status !== "error") {
    await enviarAccion({ action: "guardarMultasAsistencia", fecha, obraFiltro, multas });
  }

  btn.disabled = false;
  btn.textContent = "Guardar Asistencia del Viernes";
  if (!resp || resp.status !== "error") {
    alert("¡Asistencia y multas por polo guardadas en Google Sheets!");
  }
}

async function guardarSoloEvangelismo() {
  const fecha = claveFecha(document.getElementById("reg-fecha").value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado. No se puede guardar evangelismo para ${fechaDMA(fecha)}.`);
    return;
  }

  const btn = document.getElementById("btn-guardar-evang");
  btn.disabled = true;
  btn.textContent = "Guardando...";

  const evangelismo = OBRAS.map(o => {
    const visNum = Number(document.getElementById(`vis-${o}`).value) || 0;
    visitasCache[`${fecha}__${o}`] = visNum;
    return {
      obra: o,
      evangelizados: document.getElementById(`ev-${o}`).value,
      tratados: document.getElementById(`tr-${o}`).value,
      visitas: visNum
    };
  });
  guardarCacheVisitas();

  const resp = await enviarAccion({ action: "saveEvangelismo", fecha, evangelismo });
  btn.disabled = false;
  btn.textContent = "Guardar Evangelizados, Tratados y Visitas";
  if (!resp || resp.status !== "error") {
    alert("¡Evangelizados, tratados y visitas guardados!");
  }
}

/* =========================================================
   8. CONTROL DE CUOTAS
   ========================================================= */
function renderCuotas() {
  const thead = document.getElementById("cuotas-thead");
  thead.innerHTML = `<th class="px-3 py-3 sticky left-0 bg-slate-800">Hermano</th><th class="px-3 py-3">Obra</th>` +
    PERIODOS_CUOTAS.map(p => `<th class="px-2 py-3 text-center">${p.slice(2)}</th>`).join("") +
    `<th class="px-3 py-3 text-right">Total S/</th>`;

  let totalGlobal = 0;
  const tbody = document.getElementById("cuotas-tbody");
  tbody.innerHTML = DB.cuotas.map(c => {
    let countP = 0;
    const cells = PERIODOS_CUOTAS.map(p => {
      const isPaid = String(c[p] || "").trim().toUpperCase() === "P";
      if (isPaid) countP++;
      return `
        <td class="px-1.5 py-2 text-center">
          <button type="button" onclick="toggleCuota('${c.ID_Hermano}', '${p}', ${!isPaid})"
            class="w-7 h-7 rounded font-bold transition ${isPaid ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}">
            ${isPaid ? 'P' : '·'}
          </button>
        </td>
      `;
    }).join("");
    const monto = countP * 2;
    totalGlobal += monto;
    return `
      <tr class="hover:bg-slate-50">
        <td class="px-3 py-2 font-semibold sticky left-0 bg-white">${c.Nombres_Apellidos}</td>
        <td class="px-3 py-2 text-slate-500">${c.Obra}</td>
        ${cells}
        <td class="px-3 py-2 text-right font-bold text-emerald-700">S/ ${monto.toFixed(2)}</td>
      </tr>
    `;
  }).join("");
  document.getElementById("total-recaudado-global").textContent = `S/ ${totalGlobal.toFixed(2)}`;
}

async function toggleCuota(idHermano, periodo, pagado) {
  const row = DB.cuotas.find(c => c.ID_Hermano === idHermano);
  if (row) row[periodo] = pagado ? "P" : "";
  renderCuotas();
  await enviarAccion({ action: "toggleCuota", id_hermano: idHermano, periodo, pagado });
}

/* =========================================================
   9. MATRICULADOS (ACTIVOS / EN CURSO / INACTIVOS), CANDIDATOS Y ESTADOS
   ========================================================= */
function cambiarSubtabMatriculados(subtab) {
  subtabMatriculadosActual = subtab;
  const mapa = [
    { key: "activos", id: "subtab-mat-activos", activeCls: "bg-emerald-800 text-white shadow-sm", idleCls: "bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800" },
    { key: "curso", id: "subtab-mat-curso", activeCls: "bg-red-700 text-white shadow-sm", idleCls: "bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-800" },
    { key: "inactivos", id: "subtab-mat-inactivos", activeCls: "bg-slate-800 text-white shadow-sm", idleCls: "bg-slate-100 text-slate-700 hover:bg-slate-200" }
  ];

  mapa.forEach(item => {
    const btn = document.getElementById(item.id);
    if (!btn) return;
    btn.className = `px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${item.key === subtab ? item.activeCls : item.idleCls}`;
  });

  const descEl = document.getElementById("subtab-mat-descripcion");
  if (descEl) {
    if (subtab === "activos") {
      descEl.textContent = "Matriculados activos y sus faltas acumuladas en el mes.";
    } else if (subtab === "curso") {
      descEl.textContent = "Hermanos actualmente en curso y registro histórico de inicio/fin de curso.";
    } else {
      descEl.textContent = "Hermanos inactivos e historial de fechas de inactividad.";
    }
  }

  renderMatriculados();
}

async function cambiarEstadoCursoHermano(idHermano, opcion) {
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(idHermano).trim());
  if (!hermano) return;

  let nuevoEstado = "Activo";
  let motivo = "";
  let fechaCurso = "";
  const fechaRef = claveFecha(document.getElementById("reg-fecha")?.value) || fechaLocalIso(obtenerViernesMasReciente(new Date()));

  if (opcion === "SI") {
    fechaCurso = obtenerSiguienteViernesIso(fechaRef);
    nuevoEstado = "En Clases";
    motivo = "Marcado en curso de evangelismo";
  } else if (opcion === "INACTIVO") {
    nuevoEstado = "Inactivo";
    motivo = "Inactivo (retirado por inasistencia a cursos/evangelismo)";
  } else {
    nuevoEstado = "Activo";
    motivo = "";
    fechaCurso = "";
  }

  hermano.Estado = nuevoEstado;
  hermano.Motivo_Clases = motivo;
  hermano.Fecha_Curso = fechaCurso;

  renderWidgetClases();
  renderMatriculados();
  renderCandidatos();
  renderListaAsistencia();
  renderDashboard();

  await enviarAccion({
    action: "setEstadoHermano",
    id_hermano: idHermano,
    estado: nuevoEstado,
    motivo: motivo,
    fecha_curso: fechaCurso,
    fecha_cambio: fechaRef,
    fecha_fin: fechaRef
  });
}

async function aprobarHermano(id) {
  if (!confirm("¿Confirmas que este hermano aprobó las clases de evangelismo y vuelve a la campaña?")) return;
  const fechaRef = claveFecha(document.getElementById("reg-fecha")?.value) || fechaLocalIso(new Date());
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(id).trim());
  if (hermano) {
    hermano.Estado = "Activo";
    hermano.Motivo_Clases = "";
    hermano.Fecha_Curso = "";
    hermano.Injustificadas_Mes_Actual = 0;
    hermano.Justificadas_Mes_Actual = 0;
  }
  renderWidgetClases();
  renderMatriculados();
  renderCandidatos();
  renderListaAsistencia();
  renderDashboard();
  await enviarAccion({ action: "aprobarHermano", id_hermano: id, fecha_fin: fechaRef });
}

function obtenerMotivoHermano(m, inj, just) {
  const est = normalizarEstado(m.Estado);
  const motivoSheet = String(m.Motivo_Clases || "").trim();
  if (est === "Inactivo") return "Inactivo (retirado por inasistencia a cursos/evangelismo)";
  if (est === "En Clases") return motivoSheet || "En curso de evangelismo";
  if (inj >= 3) return "Alcanzó 3 faltas injust. en el mes (Candidato)";
  if (just >= 4) return "Alcanzó 4 faltas just. en el mes (Candidato)";
  if (inj === 2) return "2 faltas injust. en el mes";
  if (just >= 3) return `${just} faltas just. en el mes`;
  if (inj === 1) return "1 falta injust. en el mes";
  if (just > 0) return `${just} falta(s) just. en el mes`;
  return motivoSheet || "Sin faltas en el mes";
}

function renderMatriculados() {
  const fechaConsulta = claveFecha(document.getElementById("reg-fecha")?.value);
  const thead = document.getElementById("matriculados-thead");
  const tbody = document.getElementById("matriculados-tbody");
  if (!thead || !tbody) return;

  const listaActivos = DB.matriculados.filter(m => normalizarEstado(m.Estado) !== "Inactivo" && normalizarEstado(m.Estado) !== "En Clases");
  const listaCursoActivos = DB.matriculados.filter(m => normalizarEstado(m.Estado) === "En Clases");
  const listaInactivosActivos = DB.matriculados.filter(m => normalizarEstado(m.Estado) === "Inactivo");

  const cAct = document.getElementById("count-subtab-activos");
  const cCur = document.getElementById("count-subtab-curso");
  const cIna = document.getElementById("count-subtab-inactivos");
  if (cAct) cAct.textContent = listaActivos.length;
  if (cCur) cCur.textContent = listaCursoActivos.length;
  if (cIna) cIna.textContent = listaInactivosActivos.length;

  if (subtabMatriculadosActual === "curso") {
    thead.innerHTML = `
      <th class="px-4 py-3">ID</th>
      <th class="px-4 py-3">Nombres y Apellidos</th>
      <th class="px-4 py-3">Obra</th>
      <th class="px-4 py-3">Fecha Inicio</th>
      <th class="px-4 py-3">Fecha Fin / Semanas</th>
      <th class="px-4 py-3">Resultado / Estado</th>
      <th class="px-4 py-3">Acción</th>
    `;

    const registrosCurso = (DB.historialCurso && DB.historialCurso.length > 0)
      ? DB.historialCurso.slice().reverse()
      : listaCursoActivos.map(m => ({
          ID_Hermano: m.ID,
          Nombres_Apellidos: m.Nombres_Apellidos,
          Obra: m.Obra,
          Fecha_Inicio: claveFecha(m.Fecha_Curso),
          Fecha_Fin: "",
          Resultado: "En curso",
          Observacion: m.Motivo_Clases || ""
        }));

    if (registrosCurso.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-6 text-center text-slate-500">No hay registros en el historial de curso.</td></tr>`;
      return;
    }

    tbody.innerHTML = registrosCurso.map(c => {
      const sem = calcularSemanasCurso(c.Fecha_Inicio, c.Fecha_Fin);
      const resTxt = c.Resultado || "En curso";
      const esEnCurso = resTxt.toLowerCase() === "en curso";
      const badgeCls = esEnCurso
        ? "bg-red-100 text-red-800"
        : (resTxt.toLowerCase().includes("aprob") ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700");

      return `
        <tr class="hover:bg-slate-50">
          <td class="px-4 py-2.5 font-mono text-slate-500">${c.ID_Hermano}</td>
          <td class="px-4 py-2.5 font-semibold">${c.Nombres_Apellidos}</td>
          <td class="px-4 py-2.5">${c.Obra}</td>
          <td class="px-4 py-2.5">${c.Fecha_Inicio ? fechaDMA(c.Fecha_Inicio) : "—"}</td>
          <td class="px-4 py-2.5">${c.Fecha_Fin ? fechaDMA(c.Fecha_Fin) : "En curso"} ${sem > 0 ? `<span class="text-slate-500">(${sem} sem.)</span>` : ""}</td>
          <td class="px-4 py-2.5">
            <span class="px-2 py-0.5 rounded-full font-bold text-[11px] ${badgeCls}">${resTxt}</span>
          </td>
          <td class="px-4 py-2.5">
            ${esEnCurso ? `
              <div class="flex flex-wrap gap-1.5">
                <button type="button" onclick="aprobarHermano('${c.ID_Hermano}')" class="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1 rounded">Aprobar</button>
                <button type="button" onclick="cambiarEstadoCursoHermano('${c.ID_Hermano}', 'INACTIVO')" class="bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-bold px-2.5 py-1 rounded">Pasar a Inactivo</button>
              </div>
            ` : `<span class="text-slate-400 text-[11px]">${c.Observacion || "Cerrado"}</span>`}
          </td>
        </tr>
      `;
    }).join("");
    return;
  }

  if (subtabMatriculadosActual === "inactivos") {
    thead.innerHTML = `
      <th class="px-4 py-3">ID</th>
      <th class="px-4 py-3">Nombres y Apellidos</th>
      <th class="px-4 py-3">Obra</th>
      <th class="px-4 py-3">Fecha Inicio</th>
      <th class="px-4 py-3">Fecha Fin</th>
      <th class="px-4 py-3">Motivo</th>
      <th class="px-4 py-3">Acción</th>
    `;

    const tramosInactivos = (DB.historialInactividad && DB.historialInactividad.length > 0)
      ? DB.historialInactividad.slice().reverse()
      : listaInactivosActivos.map(m => ({
          ID_Hermano: m.ID,
          Nombres_Apellidos: m.Nombres_Apellidos,
          Obra: m.Obra,
          Fecha_Inicio: claveFecha(m.Fecha_Cambio_Estado),
          Fecha_Fin: "",
          Motivo: m.Motivo_Clases || "Inactivo"
        }));

    if (tramosInactivos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="px-4 py-6 text-center text-slate-500">No hay registros en el historial de inactividad.</td></tr>`;
      return;
    }

    tbody.innerHTML = tramosInactivos.map(h => {
      const sigueInactivo = !h.Fecha_Fin && listaInactivosActivos.some(m => String(m.ID).trim() === String(h.ID_Hermano).trim());
      return `
        <tr class="hover:bg-slate-50">
          <td class="px-4 py-2.5 font-mono text-slate-500">${h.ID_Hermano}</td>
          <td class="px-4 py-2.5 font-semibold">${h.Nombres_Apellidos}</td>
          <td class="px-4 py-2.5">${h.Obra}</td>
          <td class="px-4 py-2.5">${h.Fecha_Inicio ? fechaDMA(h.Fecha_Inicio) : "—"}</td>
          <td class="px-4 py-2.5">${h.Fecha_Fin ? fechaDMA(h.Fecha_Fin) : (sigueInactivo ? "Vigente" : "—")}</td>
          <td class="px-4 py-2.5 text-slate-600">${h.Motivo || "Inactivo"}</td>
          <td class="px-4 py-2.5">
            ${sigueInactivo ? `
              <button type="button" onclick="cambiarEstadoCursoHermano('${h.ID_Hermano}', 'ACTIVO')" class="bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold px-2.5 py-1 rounded">
                Reactivar
              </button>
            ` : `<span class="text-slate-400 text-[11px]">—</span>`}
          </td>
        </tr>
      `;
    }).join("");
    return;
  }

  thead.innerHTML = `
    <th class="px-4 py-3">ID</th>
    <th class="px-4 py-3">Nombres y Apellidos</th>
    <th class="px-4 py-3">Obra</th>
    <th class="px-4 py-3">Estado / En Curso</th>
    <th class="px-4 py-3">Faltas Mes Actual (Injust / Just)</th>
    <th class="px-4 py-3">Motivo</th>
  `;

  tbody.innerHTML = listaActivos.map(m => {
    const est = normalizarEstado(m.Estado);
    const inj = Number(m.Injustificadas_Mes_Actual) || 0;
    const just = Number(m.Justificadas_Mes_Actual) || 0;

    const opcionActual = est === "En Clases" ? "SI" : (est === "Inactivo" ? "INACTIVO" : "ACTIVO");

    const badgeEst = est === "Activo"
      ? (esCandidatoCurso(m) ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800")
      : est === "En Clases"
        ? "bg-red-100 text-red-800"
        : "bg-slate-200 text-slate-600";

    const etiquetaEst = (est === "Activo" && esCandidatoCurso(m)) ? "Candidato" : est;

    const clsInj = inj === 0
      ? "bg-emerald-100 text-emerald-800 border-emerald-300"
      : inj === 1
        ? "bg-amber-100 text-amber-800 border-amber-300"
        : "bg-red-100 text-red-800 border-red-300";

    const clsJust = just === 0
      ? "bg-emerald-100 text-emerald-800 border-emerald-300"
      : (just === 1 || just === 2)
        ? "bg-amber-100 text-amber-800 border-amber-300"
        : "bg-red-100 text-red-800 border-red-300";

    const faltasHtml = `
      <span class="inline-block px-2 py-0.5 rounded border font-bold ${clsInj}">Injust: ${inj}</span>
      <span class="mx-1 text-slate-400">|</span>
      <span class="inline-block px-2 py-0.5 rounded border font-bold ${clsJust}">Just: ${just}</span>
    `;

    const fCurso = claveFecha(m.Fecha_Curso);
    const extraCurso = (est === "En Clases" && fCurso)
      ? ` • Bloqueo desde ${fechaDMA(fCurso)}${fechaConsulta && !estaBloqueadoEnFecha(m, fechaConsulta) ? " (apto en fecha actual)" : ""}`
      : "";
    const motivoTexto = obtenerMotivoHermano(m, inj, just) + extraCurso;

    return `
      <tr class="hover:bg-slate-50">
        <td class="px-4 py-2.5 font-mono text-slate-500">${m.ID}</td>
        <td class="px-4 py-2.5 font-semibold">${m.Nombres_Apellidos}</td>
        <td class="px-4 py-2.5">${m.Obra}</td>
        <td class="px-4 py-2.5">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded-full font-bold text-[11px] ${badgeEst}">
              ${etiquetaEst}
            </span>
            <select onchange="cambiarEstadoCursoHermano('${m.ID}', this.value)"
              class="border border-slate-300 rounded px-2 py-1 text-[11px] font-semibold bg-white text-slate-800">
              <option value="ACTIVO" ${opcionActual === "ACTIVO" ? "selected" : ""}>En curso: No (Activo)</option>
              <option value="SI" ${opcionActual === "SI" ? "selected" : ""}>En curso: Sí</option>
              <option value="INACTIVO" ${opcionActual === "INACTIVO" ? "selected" : ""}>Inactivo</option>
            </select>
          </div>
        </td>
        <td class="px-4 py-2.5">${faltasHtml}</td>
        <td class="px-4 py-2.5 text-slate-600">${motivoTexto}</td>
      </tr>
    `;
  }).join("");
}

function renderCandidatos() {
  const todosCandidatos = DB.matriculados.filter(esCandidatoCurso);
  const badge = document.getElementById("badge-count-candidatos");
  if (badge) badge.textContent = todosCandidatos.length;

  const container = document.getElementById("lista-candidatos-body");
  if (!container) return;

  const filtroObra = document.getElementById("filtro-obra-candidatos")?.value || "TODAS";
  const lista = todosCandidatos.filter(m => filtroObra === "TODAS" || normalizarObraTexto(m.Obra) === filtroObra);

  Object.values(pickersCandidatos).forEach(pk => {
    try { pk.destroy(); } catch (e) {}
  });
  pickersCandidatos = {};

  if (lista.length === 0) {
    container.innerHTML = `
      <div class="bg-white p-6 rounded-xl shadow-sm border border-slate-200 col-span-full text-center text-slate-500 text-sm">
        No hay hermanos candidatos pendientes de decisión con el pastor en este filtro.
      </div>
    `;
    return;
  }

  const fechaBase = claveFecha(document.getElementById("reg-fecha")?.value) || fechaLocalIso(obtenerViernesMasReciente(new Date()));
  const siguienteViernesDefault = obtenerSiguienteViernesIso(fechaBase);

  container.innerHTML = lista.map(m => {
    const inj = Number(m.Injustificadas_Mes_Actual) || 0;
    const just = Number(m.Justificadas_Mes_Actual) || 0;
    const est = normalizarEstado(m.Estado);
    const razon = est === "En Clases"
      ? `Marcado En Clases sin fecha de corte (${inj} injust. / ${just} just.)`
      : (inj >= 3 && just >= 4
        ? `${inj} faltas injust. y ${just} just. en el mes`
        : inj >= 3
          ? `${inj} faltas injustificadas en el mes`
          : `${just} faltas justificadas en el mes`);

    return `
      <div class="bg-white p-4 rounded-xl shadow-sm border border-amber-200 space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs font-mono text-slate-400">${m.ID}</span>
              <h3 class="text-sm font-extrabold text-slate-900">${m.Nombres_Apellidos}</h3>
              <span class="text-[11px] font-semibold bg-slate-100 text-slate-700 px-2 py-0.5 rounded">${m.Obra}</span>
            </div>
            <p class="text-xs font-semibold text-amber-800 mt-1">${razon}</p>
          </div>
          <span class="text-[10px] font-extrabold uppercase bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full shrink-0">
            Candidato
          </span>
        </div>

        <div class="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1.5">
          <label for="cand-fecha-${m.ID}" class="block text-[11px] font-bold text-slate-600 uppercase">
            Fecha de inicio de bloqueo (viernes sugerido)
          </label>
          <input
            type="text"
            id="cand-fecha-${m.ID}"
            readonly
            value="${siguienteViernesDefault}"
            class="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold bg-white cursor-pointer"
          />
          <p class="text-[11px] text-slate-500">
            Sugerido: siguiente viernes (${fechaDMA(siguienteViernesDefault)}). Puedes cambiarlo antes de confirmar.
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onclick="decidirCandidatoNoCurso('${m.ID}')"
            class="w-full bg-emerald-700 hover:bg-emerald-800 active:bg-emerald-900 text-white text-xs font-bold py-2.5 px-3 rounded-lg transition shadow-sm">
            No curso (Queda apto)
          </button>
          <button
            type="button"
            onclick="decidirCandidatoSiCurso('${m.ID}')"
            class="w-full bg-red-700 hover:bg-red-800 active:bg-red-900 text-white text-xs font-bold py-2.5 px-3 rounded-lg transition shadow-sm">
            Sí entra a curso
          </button>
        </div>
      </div>
    `;
  }).join("");

  lista.forEach(m => {
    const inp = document.getElementById(`cand-fecha-${m.ID}`);
    if (!inp) return;
    if (typeof flatpickr === "function") {
      pickersCandidatos[m.ID] = flatpickr(inp, {
        locale: (window.flatpickr && flatpickr.l10ns && flatpickr.l10ns.es) ? flatpickr.l10ns.es : "default",
        dateFormat: "Y-m-d",
        altInput: true,
        altFormat: "d/m/Y",
        altInputClass: "w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-bold bg-white cursor-pointer",
        defaultDate: siguienteViernesDefault,
        disableMobile: true,
        enable: [
          function(date) {
            return date.getDay() === 5;
          }
        ]
      });
    }
  });
}

async function decidirCandidatoNoCurso(idHermano) {
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(idHermano).trim());
  if (!hermano) return;

  const ok = confirm(
    `¿Confirmas que ${hermano.Nombres_Apellidos} (${hermano.Obra}) NO entra a curso?\n\nSeguirá activo y apto para el siguiente viernes.`
  );
  if (!ok) return;

  const motivoApto = "APTO - No pasa a curso";
  hermano.Estado = "Activo";
  hermano.Motivo_Clases = motivoApto;
  hermano.Fecha_Curso = "";

  renderWidgetClases();
  renderMatriculados();
  renderCandidatos();
  renderListaAsistencia();

  await enviarAccion({
    action: "setEstadoHermano",
    id_hermano: idHermano,
    estado: "Activo",
    motivo: motivoApto,
    fecha_curso: ""
  });
}

async function decidirCandidatoSiCurso(idHermano) {
  const hermano = DB.matriculados.find(m => String(m.ID).trim() === String(idHermano).trim());
  if (!hermano) return;

  const picker = pickersCandidatos[idHermano];
  const rawVal = picker && picker.selectedDates && picker.selectedDates[0]
    ? fechaLocalIso(picker.selectedDates[0])
    : document.getElementById(`cand-fecha-${idHermano}`)?.value;

  const fechaCurso = claveFecha(rawVal);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaCurso)) {
    alert("Selecciona una fecha válida de viernes antes de confirmar.");
    return;
  }

  const ok = confirm(
    `¿Confirmas que ${hermano.Nombres_Apellidos} (${hermano.Obra}) SÍ entra a curso?\n\nBloqueará su asistencia a partir del viernes ${fechaDMA(fechaCurso)} (${fechaCurso}) y pasará a la ventana de Curso.`
  );
  if (!ok) return;

  const motivo = "Marcado en curso de evangelismo";
  hermano.Estado = "En Clases";
  hermano.Motivo_Clases = motivo;
  hermano.Fecha_Curso = fechaCurso;

  renderWidgetClases();
  renderMatriculados();
  renderCandidatos();
  renderListaAsistencia();
  renderDashboard();

  await enviarAccion({
    action: "setEstadoHermano",
    id_hermano: idHermano,
    estado: "En Clases",
    motivo,
    fecha_curso: fechaCurso,
    fecha_inicio: fechaCurso
  });
}

async function agregarHermano() {
  const nombre = document.getElementById("nuevo-nombre").value.trim();
  const obra = document.getElementById("nuevo-obra").value;
  if (!nombre) return;
  document.getElementById("nuevo-nombre").value = "";
  await enviarAccion({ action: "addHermano", nombre, obra });
}

/* =========================================================
   10. MULTAS POR POLO (S/ 1.00)
   ========================================================= */
function renderWidgetMultas() {
  const badge = document.getElementById("badge-count-multas");
  const body = document.getElementById("widget-multas-body");
  if (!body) return;

  const multas = Array.isArray(DB.multasPolo) ? DB.multasPolo : [];
  const pendientes = multas.filter(m => String(m.Estado_Pago || "Pendiente").trim() === "Pendiente");
  const pagadas = multas.filter(m => String(m.Estado_Pago || "").trim() === "Pagado");

  const totalPendiente = pendientes.reduce((acc, m) => acc + (Number(m.Monto) || 1), 0);
  if (badge) badge.textContent = pendientes.length;

  const porHermano = {};
  pendientes.forEach(m => {
    const idH = String(m.ID_Hermano || "").trim();
    if (!idH) return;
    if (!porHermano[idH]) {
      porHermano[idH] = {
        id_hermano: idH,
        nombre: m.Nombres_Apellidos || idH,
        obra: m.Obra || "",
        items: [],
        total: 0
      };
    }
    porHermano[idH].items.push(m);
    porHermano[idH].total += (Number(m.Monto) || 1);
  });

  const grupos = Object.values(porHermano);

  let html = `
    <div class="bg-amber-100/80 border border-amber-300 rounded-lg p-2 flex items-center justify-between">
      <span class="font-bold text-amber-950">Pendiente total:</span>
      <span class="font-extrabold text-amber-900">S/ ${totalPendiente.toFixed(2)}</span>
    </div>
  `;

  if (grupos.length === 0) {
    html += `<p class="text-slate-500 text-center py-2">No hay multas pendientes.</p>`;
  } else {
    html += grupos.map(g => `
      <div class="bg-white p-2.5 rounded-lg border border-amber-200 space-y-1.5 shadow-sm">
        <div class="flex items-center justify-between gap-2">
          <div>
            <p class="font-bold text-slate-900">${g.nombre}</p>
            <p class="text-[10px] text-slate-500">${g.id_hermano} • ${g.obra} • Debe: <b class="text-amber-800">S/ ${g.total.toFixed(2)}</b></p>
          </div>
          ${g.items.length > 1 ? `
            <button type="button" onclick="pagarTodasMultasHermano('${g.id_hermano}')"
              class="bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold px-2 py-1 rounded transition">
              Pagar todo
            </button>
          ` : ""}
        </div>
        <div class="space-y-1 pt-1 border-t border-slate-100">
          ${g.items.map(item => `
            <div class="flex items-center justify-between gap-1 text-[11px] bg-slate-50 px-2 py-1 rounded">
              <span>${fechaDMA(item.Fecha_Multa)} • S/ ${(Number(item.Monto) || 1).toFixed(2)}</span>
              <div class="flex items-center gap-1">
                <button type="button" onclick="pagarMultaPolo('${item.ID_Multa}')"
                  class="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                  Pagar
                </button>
                <button type="button" onclick="anularMultaPolo('${item.ID_Multa}')"
                  class="bg-red-100 hover:bg-red-200 text-red-800 text-[10px] font-bold px-1.5 py-0.5 rounded">
                  Anular
                </button>
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `).join("");
  }

  if (pagadas.length > 0) {
    html += `
      <div class="pt-2 border-t border-amber-200 space-y-1">
        <p class="text-[10px] font-bold text-slate-500 uppercase">Pagadas (${pagadas.length})</p>
        ${pagadas.slice(-5).reverse().map(p => `
          <div class="flex items-center justify-between text-[11px] text-slate-600 bg-white/70 px-2 py-1 rounded border border-slate-100">
            <span>${p.Nombres_Apellidos} (${fechaDMA(p.Fecha_Multa)})</span>
            <span class="font-bold text-emerald-700">S/ ${(Number(p.Monto) || 1).toFixed(2)}</span>
          </div>
        `).join("")}
      </div>
    `;
  }

  body.innerHTML = html;
}

async function pagarMultaPolo(idMulta) {
  if (!idMulta) return;
  const hoy = fechaLocalIso(new Date());
  const item = (DB.multasPolo || []).find(m => String(m.ID_Multa) === String(idMulta));
  if (item) {
    item.Estado_Pago = "Pagado";
    item.Fecha_Pago = hoy;
  }
  renderWidgetMultas();
  await enviarAccion({ action: "pagarMultaPolo", id_multa: idMulta, fecha_pago: hoy });
}

async function pagarTodasMultasHermano(idHermano) {
  if (!idHermano) return;
  const hoy = fechaLocalIso(new Date());
  (DB.multasPolo || []).forEach(m => {
    if (String(m.ID_Hermano).trim() === String(idHermano).trim() && String(m.Estado_Pago || "Pendiente").trim() === "Pendiente") {
      m.Estado_Pago = "Pagado";
      m.Fecha_Pago = hoy;
    }
  });
  renderWidgetMultas();
  await enviarAccion({ action: "pagarTodasMultasHermano", id_hermano: idHermano, fecha_pago: hoy });
}

async function anularMultaPolo(idMulta) {
  if (!idMulta) return;
  if (!confirm("¿Seguro que deseas anular esta multa por polo?")) return;
  DB.multasPolo = (DB.multasPolo || []).filter(m => String(m.ID_Multa) !== String(idMulta));
  renderWidgetMultas();
  await enviarAccion({ action: "anularMultaPolo", id_multa: idMulta });
}
