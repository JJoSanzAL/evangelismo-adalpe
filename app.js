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
let chartEvangMesCong = null, chartTratadosMesCong = null;
let activeLoginTimeout = null;
let memoriaPin = "";
let pickerViernes = null;
let pickerFechaMatricula = null;
let pickersCandidatos = {};
let panelAbiertoActual = null;
let subtabMatriculadosActual = "activos";
window.resumenCopiar = "";
const vanSvgImageCache = {};

let ultimoEstadoGraficosWeb = {
  contextoTxt: "",
  labels: [],
  seriePres: [],
  serieVan: [],
  serieCong: [],
  serieTieneVan: [],
  serieJust: [],
  serieInj: [],
  serieEv: [],
  serieTr: [],
  seriePctEfectiva: [],
  presBullet: 0,
  habBullet: 0,
  pctBullet: 0,
  detalleBullet: "",
  congregaciones: null
};

function sincronizarEstadoGraficosWeb(parcial) {
  ultimoEstadoGraficosWeb = {
    ...ultimoEstadoGraficosWeb,
    ...(parcial || {})
  };
}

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
    cuota: Array.isArray(data?.cuota) ? data.cuota : [],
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

function fechaSlashDMA(val) {
  const iso = claveFecha(val);
  const p = iso.split("-");
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(val || "");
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
      "codigo", "Codigo", "en_van", "En_Van",
      "no_salio", "No_Salio"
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

function estaMatriculadoEnFecha(hermanoOrId, fechaIso) {
  const fConsulta = claveFecha(fechaIso);
  if (!fConsulta) return true;

  const hermano = (typeof hermanoOrId === "object" && hermanoOrId !== null)
    ? hermanoOrId
    : (DB.matriculados || []).find(m => String(m.ID || "").trim() === String(hermanoOrId || "").trim());

  if (!hermano) return true;

  const fMat = claveFecha(hermano.Fecha_Matricula || hermano.fecha_matricula || "");
  if (!fMat) return true;

  return fConsulta >= fMat;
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
  if (inputEl) {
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

  const inputMatEl = document.getElementById("nuevo-fecha-matricula");
  if (inputMatEl) {
    if (typeof flatpickr === "function") {
      pickerFechaMatricula = flatpickr(inputMatEl, {
        locale: (window.flatpickr && flatpickr.l10ns && flatpickr.l10ns.es) ? flatpickr.l10ns.es : "default",
        dateFormat: "Y-m-d",
        altInput: true,
        altFormat: "d/m/Y",
        altInputClass: "border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold bg-white cursor-pointer w-full sm:w-44",
        defaultDate: viernesInicial,
        disableMobile: true,
        enable: [
          function(date) {
            return date.getDay() === 5;
          }
        ]
      });
    } else {
      inputMatEl.value = fechaLocalIso(viernesInicial);
    }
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
  if (dockEl) {
    dockEl.classList.add("is-visible");
    if (!document.body.classList.contains("presentation-mode")) {
      dockEl.style.display = "";
    }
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
      const cbName = "adalpeSaveCb_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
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
  const activeClasses = ["nav-pill-active", "font-bold", "border-emerald-800", "bg-emerald-800", "text-white", "shadow-sm"];
  const inactiveClasses = ["font-semibold", "border-slate-200", "bg-slate-50", "text-slate-700"];

  ["dashboard", "asistencia", "cuotas", "matriculados", "candidatos"].forEach(t => {
    const viewEl = document.getElementById(`view-${t}`);
    const tabEl = document.getElementById(`tab-${t}`);
    if (viewEl) viewEl.classList.add("hidden");
    if (tabEl) {
      tabEl.classList.remove("tab-active", ...activeClasses);
      tabEl.classList.add(...inactiveClasses);
    }
  });

  const targetView = document.getElementById(`view-${tab}`);
  const targetTab = document.getElementById(`tab-${tab}`);
  if (targetView) targetView.classList.remove("hidden");
  if (targetTab) {
    targetTab.classList.remove(...inactiveClasses);
    targetTab.classList.add(...activeClasses);
  }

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
    if (dockEl) {
      dockEl.classList.toggle("is-visible", loginOculto);
      dockEl.style.display = "";
    }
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

function esRegistroPresenteEnVan(reg) {
  if (!reg || parsearCodigoAsistencia(reg) !== 1) return false;
  const valVan = String(reg.En_Van ?? reg.en_van ?? "").trim().toUpperCase();
  if (["SI", "SÍ", "TRUE", "1", "YES"].includes(valVan)) return true;
  const obsTxt = extraerTextoObservacion(reg)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return /\bvan\b/.test(obsTxt);
}

function obtenerSedeAsistenciaNormalizada(reg) {
  const sedeRaw = String(reg.Sede_Asistencia || reg.sede_asistencia || "").trim();
  const sedeNorm = sedeRaw ? (normalizarObraTexto(sedeRaw) || sedeRaw) : "";
  if (sedeNorm && OBRAS.includes(sedeNorm)) return sedeNorm;
  const origenReg = normalizarObraTexto(reg.Obra) || String(reg.Obra || "").trim();
  return origenReg || sedeNorm || OBRAS[0];
}

function construirMapaMatriculados() {
  const map = new Map();
  (DB.matriculados || []).forEach(m => {
    const idKey = String(m.ID || m.ID_Hermano || "").trim();
    if (idKey) map.set(idKey, m);
  });
  return map;
}

function obtenerOrigenRegistroAsis(reg, matMap) {
  const origenReg = normalizarObraTexto(reg?.Obra) || String(reg?.Obra || "").trim();
  if (origenReg) return origenReg;
  const idH = String(reg?.ID_Hermano || reg?.ID || "").trim();
  const mat = matMap ? matMap.get(idH) : null;
  const origenMat = mat ? (normalizarObraTexto(mat.Obra) || String(mat.Obra || "").trim()) : "";
  return origenMat || "";
}

function desglosarPresenciaEnRegistros(regs, obraFiltro, matMap) {
  let propios = 0;
  let enVan = 0;
  let otraCongregacion = 0;

  regs.forEach(r => {
    if (!r || parsearCodigoAsistencia(r) !== 1) return;
    if (estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha))) return;

    const sedeEf = obtenerSedeAsistenciaNormalizada(r);
    if (obraFiltro && obraFiltro !== "TODAS" && sedeEf !== obraFiltro) return;

    const origen = obtenerOrigenRegistroAsis(r, matMap);
    const usaVan = esRegistroPresenteEnVan(r);

    if (obraFiltro && obraFiltro !== "TODAS") {
      if (origen === obraFiltro && !usaVan) {
        propios += 1;
      } else if (usaVan) {
        enVan += 1;
      } else {
        otraCongregacion += 1;
      }
    } else {
      if (usaVan) {
        enVan += 1;
      } else if (origen && sedeEf && origen !== sedeEf) {
        otraCongregacion += 1;
      } else {
        propios += 1;
      }
    }
  });

  const apoyoTotal = enVan + otraCongregacion;
  const totalEnCampo = propios + apoyoTotal;
  return { propios, enVan, otraCongregacion, apoyoTotal, totalEnCampo };
}

function construirResumenMensualTotalAdalpe(asisActivos, matMap) {
  const salidasVanMap = new Map();
  const congPorFechaSede = new Map();
  let totalCongregacionSinFechaSede = 0;

  asisActivos.forEach(r => {
    if (!r || parsearCodigoAsistencia(r) !== 1) return;
    const sedeEf = obtenerSedeAsistenciaNormalizada(r);
    const origen = obtenerOrigenRegistroAsis(r, matMap);
    const usaVan = esRegistroPresenteEnVan(r);
    const fIso = claveFecha(r.Fecha) || "sin-fecha";
    const keyFS = `${fIso}__${sedeEf || origen || "Sede"}`;

    if (usaVan) {
      const actual = salidasVanMap.get(keyFS) || {
        fecha: fIso,
        obra: sedeEf || origen || "Sede",
        cant: 0
      };
      actual.cant += 1;
      salidasVanMap.set(keyFS, actual);
    } else if (origen && sedeEf && origen !== sedeEf) {
      congPorFechaSede.set(keyFS, (congPorFechaSede.get(keyFS) || 0) + 1);
    }
  });

  const salidasOrdenadas = Array.from(salidasVanMap.values()).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const clavesUsadas = new Set();
  const lineas = [];

  salidasOrdenadas.forEach(s => {
    const keyFS = `${s.fecha}__${s.obra}`;
    clavesUsadas.add(keyFS);
    const apoyoCong = congPorFechaSede.get(keyFS) || 0;
    const parteCong = apoyoCong > 0 ? ` | + ${apoyoCong} congregación` : "";
    lineas.push(`+ ${s.cant} Van: ${s.obra}${parteCong}`);
  });

  congPorFechaSede.forEach((cantCong, keyFS) => {
    if (!clavesUsadas.has(keyFS) && cantCong > 0) {
      totalCongregacionSinFechaSede += cantCong;
    }
  });

  if (totalCongregacionSinFechaSede > 0) {
    lineas.push(`+ ${totalCongregacionSinFechaSede} congregación`);
  }

  return {
    lineas
  };
}

function extraerDestinoVanEnRegistro(reg) {
  if (!reg) return "";
  const sedeRaw = String(reg.Sede_Asistencia || reg.sede_asistencia || "").trim();
  const sedeNorm = sedeRaw ? (normalizarObraTexto(sedeRaw) || sedeRaw) : "";
  const origenReg = normalizarObraTexto(reg.Obra) || String(reg.Obra || "").trim();
  if (sedeNorm && sedeNorm !== origenReg) return sedeNorm;

  const obsTxt = extraerTextoObservacion(reg);
  if (obsTxt) {
    const matchObs = obsTxt.match(/(?:van\s*(?:a|en|hacia|para)?|destino|sede)[:\s\-]+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+)/i);
    if (matchObs && matchObs[1]) {
      const destNorm = normalizarObraTexto(matchObs[1].split("•")[0].trim());
      if (destNorm && destNorm !== origenReg) return destNorm;
    }
  }
  return "";
}

function calcularBaseYVanObraEnFecha(fechaIso, obraNombre, matMap) {
  const fIso = claveFecha(fechaIso);
  const regsFecha = (DB.asistencia || []).filter(r => claveFecha(r.Fecha) === fIso);

  const idsRegistrados = new Set(regsFecha.map(r => String(r.ID_Hermano || r.ID || "").trim()).filter(Boolean));
  const idsYaContados = new Set();

  let presentesPropios = 0;
  let faltasPropias = 0;

  const vanSalidasPorDestino = new Map();

  regsFecha.forEach(r => {
    const idH = String(r.ID_Hermano || r.ID || "").trim();
    if (!idH) return;
    if (estaInactivoEnFecha(idH, fIso) || estaBloqueadoEnFecha(idH, fIso)) return;

    const origen = obtenerOrigenRegistroAsis(r, matMap);
    if (origen !== obraNombre) return;

    idsYaContados.add(idH);

    const cod = parsearCodigoAsistencia(r);
    const sedeEf = obtenerSedeAsistenciaNormalizada(r);
    const usaVan = esRegistroPresenteEnVan(r);
    const salioDeSuObra = Boolean(sedeEf && sedeEf !== obraNombre);

    if (cod === 1) {
      if (usaVan || salioDeSuObra) {
        if (usaVan) {
          const destino = extraerDestinoVanEnRegistro(r) || (salioDeSuObra ? sedeEf : "");
          const keyDest = `${destino}__${fIso}`;
          const prev = vanSalidasPorDestino.get(keyDest) || { destino, fecha: fIso, cant: 0 };
          prev.cant += 1;
          vanSalidasPorDestino.set(keyDest, prev);
        }
      } else {
        presentesPropios += 1;
      }
    } else if (cod === 0 || cod === 2) {
      faltasPropias += 1;
    }
  });

  if (regsFecha.length > 0) {
    (DB.matriculados || []).forEach(m => {
      const idH = String(m.ID || m.ID_Hermano || "").trim();
      if (!idH || idsYaContados.has(idH) || idsRegistrados.has(idH)) return;
      if (!estaMatriculadoEnFecha(m, fIso) || estaInactivoEnFecha(m, fIso) || estaBloqueadoEnFecha(m, fIso)) return;
      const origenMat = normalizarObraTexto(m.Obra) || String(m.Obra || "").trim();
      if (origenMat === obraNombre) {
        faltasPropias += 1;
      }
    });
  }

  const baseObraFecha = presentesPropios + faltasPropias;
  return {
    fecha: fIso,
    presentesPropios,
    faltasPropias,
    baseObraFecha,
    vanSalidas: Array.from(vanSalidasPorDestino.values())
  };
}

function construirDetalleApoyoObraEnMes(asisActivos, obraFiltro, matMap, fechasPeriodo) {
  const eventos = [];

  asisActivos.forEach(r => {
    if (!r || parsearCodigoAsistencia(r) !== 1) return;
    const sedeEf = obtenerSedeAsistenciaNormalizada(r);
    if (obraFiltro && obraFiltro !== "TODAS" && sedeEf !== obraFiltro) return;

    const origen = obtenerOrigenRegistroAsis(r, matMap);
    const usaVan = esRegistroPresenteEnVan(r);
    const fIso = claveFecha(r.Fecha) || "";

    if (!usaVan && origen && sedeEf && origen !== sedeEf) {
      eventos.push({
        tipo: "positivo",
        fecha: fIso,
        etiqueta: origen,
        cant: 1
      });
    }
  });

  const fechasTarget = Array.isArray(fechasPeriodo) && fechasPeriodo.length > 0
    ? fechasPeriodo
    : [...new Set(asisActivos.map(r => claveFecha(r.Fecha)).filter(Boolean))];

  fechasTarget.forEach(fIso => {
    const calc = calcularBaseYVanObraEnFecha(fIso, obraFiltro, matMap);
    calc.vanSalidas.forEach(v => {
      eventos.push({
        tipo: "van_negativo",
        fecha: v.fecha,
        etiqueta: v.destino ? `Van Misionera en ${v.destino}` : "Van Misionera",
        cant: v.cant
      });
    });
  });

  const agrupado = new Map();
  eventos.forEach(ev => {
    const incluirFecha = ev.tipo === "positivo";
    const key = incluirFecha
      ? `${ev.tipo}__${ev.fecha}__${ev.etiqueta}`
      : `${ev.tipo}__${ev.etiqueta}`;
    const prev = agrupado.get(key) || {
      tipo: ev.tipo,
      fecha: incluirFecha ? ev.fecha : "",
      etiqueta: ev.etiqueta,
      cant: 0
    };
    prev.cant += ev.cant;
    agrupado.set(key, prev);
  });

  return Array.from(agrupado.values())
    .sort((a, b) => {
      if (a.tipo !== b.tipo) return a.tipo === "van_negativo" ? -1 : 1;
      return a.fecha.localeCompare(b.fecha) || a.etiqueta.localeCompare(b.etiqueta);
    })
    .map(item => {
      const fTxt = item.fecha ? ` (${fechaSlashDMA(item.fecha)})` : "";
      if (item.tipo === "van_negativo") {
        return {
          tipo: item.tipo,
          signo: "-",
          cant: item.cant,
          etiqueta: item.etiqueta,
          fechaTxt: fTxt,
          texto: `- ${item.cant} ${item.etiqueta}${fTxt}`
        };
      }
      return {
        tipo: item.tipo,
        signo: "+",
        cant: item.cant,
        etiqueta: item.etiqueta,
        fechaTxt: fTxt,
        texto: `+ ${item.cant} ${item.etiqueta}${fTxt}`
      };
    });
}

function renderizarEtiquetaVanMisionera(elId, tieneVan, varianteColor = "blue") {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!tieneVan) {
    el.textContent = "";
    el.className = "hidden";
    return;
  }
  const cls = varianteColor === "orange"
    ? "text-xs sm:text-sm font-extrabold text-orange-700 whitespace-nowrap"
    : "text-xs sm:text-sm font-extrabold text-blue-700 whitespace-nowrap";
  el.textContent = "Van Misionera";
  el.className = cls;
}

function obtenerImagenVanSvg(colorHex) {
  const key = String(colorHex || "#2563eb").trim();
  if (vanSvgImageCache[key]) return vanSvgImageCache[key];

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="16" viewBox="0 0 24 16">
      <path d="M2.5 3.5h12.2c1.1 0 2.1.5 2.8 1.4l2.7 3.3c.5.6.8 1.3.8 2.1v1.7c0 .8-.7 1.5-1.5 1.5h-.9a2.6 2.6 0 0 0-5.2 0H9.6a2.6 2.6 0 0 0-5.2 0H3c-.8 0-1.5-.7-1.5-1.5V5c0-.8.7-1.5 1.5-1.5z" fill="${key}" stroke="#ffffff" stroke-width="1"/>
      <rect x="3.5" y="5.2" width="3.4" height="2.7" rx="0.6" fill="#ffffff"/>
      <rect x="7.8" y="5.2" width="3.4" height="2.7" rx="0.6" fill="#ffffff"/>
      <path d="M12.2 5.2h2.3l2.2 2.7h-4.5z" fill="#ffffff"/>
      <circle cx="7" cy="13.2" r="2.1" fill="#1e293b" stroke="#ffffff" stroke-width="0.9"/>
      <circle cx="7" cy="13.2" r="0.7" fill="#ffffff"/>
      <circle cx="16" cy="13.2" r="2.1" fill="#1e293b" stroke="#ffffff" stroke-width="0.9"/>
      <circle cx="16" cy="13.2" r="0.7" fill="#ffffff"/>
    </svg>
  `.trim();

  const img = new Image();
  img.onload = () => {
    try {
      if (chartVarEvang) chartVarEvang.draw();
      if (chartVarTratados) chartVarTratados.draw();
    } catch (e) {}
  };
  img.src = "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  vanSvgImageCache[key] = img;
  return img;
}

function dibujarMiniVanEnCanvas(ctx, cx, cy, colorHex) {
  const img = obtenerImagenVanSvg(colorHex);
  const w = 22;
  const h = 15;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  }
}

function calcularTechoEjeY(valores, esPopup = false) {
  const nums = (Array.isArray(valores) ? valores : [])
    .map(v => Number(v))
    .filter(v => Number.isFinite(v) && v > 0);
  const maxVal = nums.length > 0 ? Math.max(...nums) : 0;
  if (maxVal <= 0) return 5;

  let paso = 1;
  if (maxVal <= 10) paso = 1;
  else if (maxVal <= 20) paso = 2;
  else if (maxVal <= 50) paso = 10;
  else if (maxVal <= 100) paso = 20;
  else if (maxVal <= 500) paso = 50;
  else paso = 100;

  const techo = Math.ceil(maxVal / paso) * paso;
  return techo;
}

function crearGraficoHermanosConApoyo(canvasId, instanceRef, propiosArr, vanArr, congArr, labelsArr, esPopup = false, congDetalleArr = null) {
  if (instanceRef) instanceRef.destroy();
  const safePropios = Array.isArray(propiosArr) ? propiosArr.map(v => Number(v) || 0) : [];
  const safeVan = Array.isArray(vanArr) ? vanArr.map(v => Number(v) || 0) : safePropios.map(() => 0);
  const safeCong = Array.isArray(congArr) ? congArr.map(v => Number(v) || 0) : safePropios.map(() => 0);
  const safeCongDet = Array.isArray(congDetalleArr) ? congDetalleArr : safePropios.map(() => []);

  const avgPropios = safePropios.length > 0
    ? Number((safePropios.reduce((a, b) => a + b, 0) / safePropios.length).toFixed(1))
    : 0;
  const avgSeries = safePropios.map(() => avgPropios);

  const esEscritorio = !window.matchMedia || window.matchMedia("(min-width: 768px)").matches;
  const fontEtiqueta = esEscritorio ? (esPopup ? "bold 12px sans-serif" : "bold 11px sans-serif") : "bold 10px sans-serif";
  const fontTick = esEscritorio ? (esPopup ? 12 : 11) : 10;
  const fontLegend = esEscritorio ? (esPopup ? 12 : 11) : 9;

  const suggestedMax = calcularTechoEjeY([...safePropios, ...safeVan, ...safeCong, avgPropios], esPopup);
  const stepSizeY = suggestedMax <= 10 ? 1 : (suggestedMax <= 20 ? 2 : (suggestedMax <= 50 ? 10 : (suggestedMax <= 100 ? 20 : 50)));

  const etiquetasPlugin = {
    id: "etiquetasHermanosApoyo_" + canvasId,
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const metaVan = chart.getDatasetMeta(0);
      const metaCong = chart.getDatasetMeta(1);
      const metaLinea = chart.getDatasetMeta(2);

      ctx.save();
      ctx.font = fontEtiqueta;
      ctx.textAlign = "center";

      if (metaVan && metaVan.data) {
        metaVan.data.forEach((bar, idx) => {
          const v = safeVan[idx] || 0;
          if (v > 0 && bar && !Number.isNaN(bar.x) && !Number.isNaN(bar.y)) {
            ctx.fillStyle = "#0f766e";
            ctx.textBaseline = "bottom";
            ctx.fillText(`+${v}`, bar.x, bar.y - 3);
          }
        });
      }

      if (metaCong && metaCong.data) {
        metaCong.data.forEach((bar, idx) => {
          const c = safeCong[idx] || 0;
          if (c > 0 && bar && !Number.isNaN(bar.x) && !Number.isNaN(bar.y)) {
            const detArr = Array.isArray(safeCongDet[idx]) ? safeCongDet[idx] : [];
            const obrasTxt = detArr.length > 0 ? ` (${detArr.join(", ")})` : "";
            ctx.fillStyle = "#4338ca";
            ctx.textBaseline = "bottom";
            ctx.fillText(`+${c}${obrasTxt}`, bar.x, bar.y - 3);
          }
        });
      }

      if (metaLinea && metaLinea.data) {
        metaLinea.data.forEach((pt, idx) => {
          const pr = safePropios[idx] || 0;
          if (pt && !Number.isNaN(pt.x) && !Number.isNaN(pt.y)) {
            ctx.fillStyle = "#15803d";
            ctx.textBaseline = "bottom";
            ctx.fillText(String(pr), pt.x, pt.y - 6);
          }
        });
      }

      ctx.restore();
    }
  };

  return new Chart(document.getElementById(canvasId), {
    type: "bar",
    data: {
      labels: labelsArr || [],
      datasets: [
        {
          type: "bar",
          label: "Van",
          data: safeVan,
          backgroundColor: "rgba(15, 118, 110, 0.28)",
          borderColor: "#0f766e",
          borderWidth: 1.2,
          borderRadius: 4,
          barThickness: 13,
          order: 2
        },
        {
          type: "bar",
          label: "Congregación",
          data: safeCong,
          backgroundColor: "rgba(67, 56, 202, 0.24)",
          borderColor: "#4338ca",
          borderWidth: 1.2,
          borderRadius: 4,
          barThickness: 13,
          order: 2
        },
        {
          type: "line",
          label: "Presentes efectivos",
          data: safePropios,
          borderColor: "#16a34a",
          backgroundColor: "rgba(22, 163, 74, 0.14)",
          pointStyle: "circle",
          fill: true,
          tension: 0.15,
          borderWidth: 2.2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: "#16a34a",
          pointBorderColor: "#ffffff",
          pointBorderWidth: 1.5,
          order: 0
        },
        {
          type: "line",
          label: `Promedio (${avgPropios})`,
          data: avgSeries,
          borderColor: "#64748b",
          backgroundColor: "transparent",
          pointStyle: "line",
          borderDash: [5, 5],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false,
          tension: 0,
          order: 1
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: 18, right: 12, left: 4 }
      },
      scales: {
        y: {
          beginAtZero: true,
          suggestedMax,
          ticks: { stepSize: stepSizeY, precision: 0, font: { size: fontTick, weight: "600" }, color: "#334155" }
        },
        x: {
          ticks: { font: { size: fontTick, weight: "600" }, color: "#334155" }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: {
            usePointStyle: true,
            boxWidth: 10,
            boxHeight: 10,
            padding: 8,
            font: { size: fontLegend, weight: "600" }
          }
        },
        tooltip: {
          backgroundColor: "#0f172a",
          padding: 10,
          titleFont: { size: fontTick + 1 },
          bodyFont: { size: fontTick },
          callbacks: {
            label: (ctx) => {
              const lbl = String(ctx.dataset.label || "");
              if (lbl.startsWith("Promedio")) return `Promedio periodo: ${avgPropios}`;
              const idx = ctx.dataIndex;
              const pr = safePropios[idx] || 0;
              const v = safeVan[idx] || 0;
              const c = safeCong[idx] || 0;
              const detArr = Array.isArray(safeCongDet[idx]) ? safeCongDet[idx] : [];
              const detTxt = detArr.length > 0 ? ` [${detArr.join(", ")}]` : "";
              const ap = v + c;
              if (lbl === "Van") return `Van: +${v}`;
              if (lbl === "Congregación") return `Congregación: +${c}${detTxt}`;
              if (idx === 0) return `Presentes efectivos: ${pr} (Apoyo: ${ap})`;
              const prev = safePropios[idx - 1];
              const diff = pr - prev;
              const trendTag = diff > 0
                ? `▲ Subió +${diff} vs. anterior`
                : (diff < 0 ? `▼ Bajó ${Math.abs(diff)} vs. anterior` : `Sin cambio vs. anterior`);
              return `Presentes efectivos: ${pr} (${trendTag}) • Apoyo: ${ap}`;
            }
          }
        }
      }
    },
    plugins: [etiquetasPlugin]
  });
}

function crearGraficoLineaConApoyo(canvasId, instanceRef, labelText, dataArr, colorHex, labelsArr, tieneVanArr, esPopup = false) {
  if (instanceRef) instanceRef.destroy();
  const safeArr = Array.isArray(dataArr) ? dataArr.map(v => Number(v) || 0) : [];
  const safeVanFlag = Array.isArray(tieneVanArr) ? tieneVanArr.map(Boolean) : safeArr.map(() => false);

  const avgVal = safeArr.length > 0
    ? Number((safeArr.reduce((a, b) => a + b, 0) / safeArr.length).toFixed(1))
    : 0;
  const avgSeries = safeArr.map(() => avgVal);

  const esEscritorio = !window.matchMedia || window.matchMedia("(min-width: 768px)").matches;
  const fontEtiqueta = esEscritorio ? (esPopup ? "bold 12px sans-serif" : "bold 11px sans-serif") : "bold 10px sans-serif";
  const fontTick = esEscritorio ? (esPopup ? 12 : 11) : 10;
  const fontLegend = esEscritorio ? (esPopup ? 12 : 11) : 9;

  const hayAlgunaVan = safeVanFlag.some(Boolean);
  const suggestedMax = calcularTechoEjeY([...safeArr, avgVal], esPopup);
  const stepSizeY = suggestedMax <= 10 ? 1 : (suggestedMax <= 20 ? 2 : (suggestedMax <= 50 ? 10 : (suggestedMax <= 100 ? 20 : 50)));

  const rgbaMap = {
    "#f97316": "rgba(249, 115, 22, 0.16)",
    "#2563eb": "rgba(37, 99, 235, 0.16)"
  };
  const areaColor = rgbaMap[colorHex] || "rgba(37, 99, 235, 0.14)";

  const valoresSobrePuntosPlugin = {
    id: "valoresSobrePuntos_" + canvasId,
    afterDatasetsDraw(chart) {
      const { ctx, data } = chart;
      const metaLinea = chart.getDatasetMeta(0);

      ctx.save();
      ctx.font = fontEtiqueta;
      ctx.textAlign = "center";

      if (metaLinea && metaLinea.data) {
        metaLinea.data.forEach((pt, idx) => {
          const val = data.datasets[0]?.data?.[idx];
          if (val === undefined || val === null) return;
          ctx.fillStyle = colorHex;
          ctx.textBaseline = "bottom";
          ctx.fillText(String(val), pt.x, pt.y - 6);

          if (safeVanFlag[idx]) {
            dibujarMiniVanEnCanvas(ctx, pt.x, pt.y - 25, colorHex);
          }
        });
      }

      ctx.restore();
    }
  };

  const datasets = [
    {
      type: "line",
      label: labelText,
      data: safeArr,
      borderColor: colorHex,
      backgroundColor: areaColor,
      pointStyle: "circle",
      fill: true,
      tension: 0.15,
      borderWidth: 2.2,
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: colorHex,
      pointBorderColor: "#ffffff",
      pointBorderWidth: 1.5,
      order: 0
    },
    {
      type: "line",
      label: `Promedio (${avgVal})`,
      data: avgSeries,
      borderColor: "#64748b",
      backgroundColor: "transparent",
      pointStyle: "line",
      borderDash: [5, 5],
      borderWidth: 1.5,
      pointRadius: 0,
      fill: false,
      tension: 0,
      order: 1
    }
  ];

  return new Chart(document.getElementById(canvasId), {
    type: "line",
    data: {
      labels: labelsArr || [],
      datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: hayAlgunaVan ? 26 : 16, right: 12, left: 4 }
      },
      scales: {
        y: {
          beginAtZero: true,
          suggestedMax,
          ticks: { stepSize: stepSizeY, precision: 0, font: { size: fontTick, weight: "600" }, color: "#334155" }
        },
        x: {
          ticks: { font: { size: fontTick, weight: "600" }, color: "#334155" }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: {
            usePointStyle: true,
            boxWidth: 10,
            boxHeight: 10,
            padding: 8,
            font: { size: fontLegend, weight: "600" }
          }
        },
        tooltip: {
          backgroundColor: "#0f172a",
          padding: 10,
          titleFont: { size: fontTick + 1 },
          bodyFont: { size: fontTick },
          callbacks: {
            label: (ctx) => {
              const lbl = String(ctx.dataset.label || "");
              if (lbl.startsWith("Promedio")) return `Promedio periodo: ${avgVal}`;
              const idx = ctx.dataIndex;
              const val = safeArr[idx] || 0;
              const vanTag = safeVanFlag[idx] ? " • 🚐 Van Misionera" : "";
              if (idx === 0) return `${labelText}: ${val}${vanTag}`;
              const prev = safeArr[idx - 1];
              const diff = val - prev;
              const trendTag = diff > 0
                ? `▲ Subió +${diff} vs. anterior`
                : (diff < 0 ? `▼ Bajó ${Math.abs(diff)} vs. anterior` : `Sin cambio vs. anterior`);
              return `${labelText}: ${val} (${trendTag})${vanTag}`;
            }
          }
        }
      }
    },
    plugins: [valoresSobrePuntosPlugin]
  });
}

function crearBulletAsistenciaEfectiva(canvasId, instanceRef, presentesVal, habilitadosVal, pctCumplimiento, detalleResumen) {
  if (instanceRef) instanceRef.destroy();
  const canvasEl = document.getElementById(canvasId);
  if (!canvasEl) return null;

  const actualReal = Math.max(0, Number(presentesVal) || 0);
  const referencia = Math.max(actualReal, Number(habilitadosVal) || 0, 1);
  const pct = Math.max(0, Math.min(100, Number(pctCumplimiento) || 0));
  const subInfo = detalleResumen || `${actualReal} de ${referencia} habilitados`;

  const colorBarra = pct >= 80 ? "#047857" : (pct >= 60 ? "#0369a1" : "#b45309");

  const bulletPlugin = {
    id: "bulletTraditionalPlugin_" + canvasId,
    beforeDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      if (!chartArea || !scales.x || !scales.y) return;
      const xScale = scales.x;
      const yCenter = scales.y.getPixelForValue(0);

      const bandHeight = Math.min(54, Math.max(36, (chartArea.bottom - chartArea.top) * 0.36));
      const bandTop = Math.max(chartArea.top + 24, yCenter - bandHeight / 2);
      const bandBottom = bandTop + bandHeight;

      const bands = [
        { from: 0.0, to: 0.6, color: "#f1f5f9" },
        { from: 0.6, to: 0.8, color: "#e0f2fe" },
        { from: 0.8, to: 1.0, color: "#dcfce7" }
      ];

      ctx.save();

      ctx.fillStyle = "#0f172a";
      ctx.font = "800 14px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(`${pct}%`, chartArea.left, chartArea.top + 11);

      ctx.fillStyle = "#475569";
      ctx.font = "600 11px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(subInfo, chartArea.right, chartArea.top + 11);

      bands.forEach(b => {
        const xStart = xScale.getPixelForValue(referencia * b.from);
        const xEnd = xScale.getPixelForValue(referencia * b.to);
        ctx.fillStyle = b.color;
        ctx.fillRect(xStart, bandTop, Math.max(0, xEnd - xStart), bandHeight);
      });

      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(
        xScale.getPixelForValue(0),
        bandTop,
        Math.max(0, xScale.getPixelForValue(referencia) - xScale.getPixelForValue(0)),
        bandHeight
      );

      [
        { frac: 0.6, label: "60%", color: "#d97706" },
        { frac: 0.8, label: "80%", color: "#059669" }
      ].forEach(m => {
        const xMark = xScale.getPixelForValue(referencia * m.frac);
        ctx.beginPath();
        ctx.moveTo(xMark, bandTop - 4);
        ctx.lineTo(xMark, bandBottom + 4);
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = m.color;
        ctx.font = "bold 9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(m.label, xMark, bandTop - 7);
      });

      const xTarget = xScale.getPixelForValue(referencia);
      ctx.beginPath();
      ctx.moveTo(xTarget, bandTop - 6);
      ctx.lineTo(xTarget, bandBottom + 6);
      ctx.strokeStyle = "#1e3a8a";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([]);
      ctx.stroke();

      ctx.fillStyle = "#1e3a8a";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText("Meta", xTarget, bandTop - 7);

      ctx.fillStyle = "#64748b";
      ctx.font = "500 10px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Franjas: <60% base · 60–80% aceptable · 80–100% óptimo", chartArea.left, bandBottom + 18);

      ctx.restore();
    },
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      if (!chartArea || !scales.x || !scales.y) return;
      const xScale = scales.x;
      const yCenter = scales.y.getPixelForValue(0);
      const xStart = xScale.getPixelForValue(0);
      const xEnd = xScale.getPixelForValue(actualReal);
      const labelPct = `${pct}%`;

      ctx.save();
      if (!Number.isNaN(xEnd) && !Number.isNaN(yCenter)) {
        const anchoBarraPx = Math.max(0, xEnd - xStart);
        ctx.font = "800 11px sans-serif";
        ctx.textBaseline = "middle";
        const textW = ctx.measureText(labelPct).width;
        if (anchoBarraPx >= textW + 14) {
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.fillText(labelPct, xStart + anchoBarraPx / 2, yCenter);
        } else {
          ctx.fillStyle = colorBarra;
          ctx.textAlign = "left";
          const xPos = Math.min(xEnd + 6, chartArea.right - textW - 2);
          ctx.fillText(labelPct, xPos, yCenter);
        }
      }
      ctx.restore();
    }
  };

  return new Chart(canvasEl, {
    type: "bar",
    data: {
      labels: ["Efectiva"],
      datasets: [
        {
          label: "Presentes efectivos",
          data: [actualReal],
          backgroundColor: colorBarra,
          borderRadius: 4,
          barThickness: 18
        }
      ]
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: 8, right: 34, left: 2, bottom: 6 }
      },
      scales: {
        x: {
          beginAtZero: true,
          suggestedMax: referencia,
          grid: { color: "rgba(148, 163, 184, 0.16)" },
          ticks: { precision: 0, font: { size: 10, weight: "600" }, color: "#475569" }
        },
        y: {
          grid: { display: false },
          ticks: { font: { size: 11, weight: "bold" }, color: "#1e293b" }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            padding: 10,
            font: { size: 10, weight: "600" },
            generateLabels: () => [
              { text: `Presentes (${actualReal})`, fillStyle: colorBarra, strokeStyle: "transparent" },
              { text: "Umbral 60%", fillStyle: "#d97706", strokeStyle: "transparent" },
              { text: "Umbral 80%", fillStyle: "#059669", strokeStyle: "transparent" },
              { text: `Habilitados (${referencia})`, fillStyle: "#1e3a8a", strokeStyle: "transparent" }
            ]
          }
        },
        tooltip: {
          backgroundColor: "#0f172a",
          padding: 10,
          callbacks: {
            label: () => `Asistencia efectiva: ${pct}% (${subInfo})`
          }
        }
      }
    },
    plugins: [bulletPlugin]
  });
}

function actualizarTextoLineaEstado(elId, arr, unidad, idxObjetivo, tieneVanArr) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!arr || arr.length === 0) {
    el.textContent = "Sin datos";
    return;
  }
  const idx = (typeof idxObjetivo === "number" && idxObjetivo >= 0 && idxObjetivo < arr.length)
    ? idxObjetivo
    : arr.length - 1;

  const vanIcono = (Array.isArray(tieneVanArr) && tieneVanArr[idx]) ? " • 🚐" : "";

  if (idx === 0) {
    el.textContent = `Actual: ${arr[idx]} ${unidad} (primer registro)${vanIcono}`;
    el.className = "text-[11px] font-semibold text-slate-600 mb-2";
    return;
  }
  const diff = arr[idx] - arr[idx - 1];
  if (diff > 0) {
    el.textContent = `▲ Subió +${diff} vs. anterior (Actual: ${arr[idx]})${vanIcono}`;
    el.className = "text-[11px] font-bold text-emerald-700 mb-2";
  } else if (diff < 0) {
    el.textContent = `▼ Bajó ${Math.abs(diff)} vs. anterior (Actual: ${arr[idx]})${vanIcono}`;
    el.className = "text-[11px] font-bold text-red-700 mb-2";
  } else {
    el.textContent = `Sin cambio vs. anterior (Actual: ${arr[idx]})${vanIcono}`;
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

function aplicarFlechaDesdeDiferencia(flechaId, diff) {
  const flechaEl = document.getElementById(flechaId);
  if (!flechaEl) return;

  if (typeof diff !== "number" || !Number.isFinite(diff) || diff === 0) {
    flechaEl.textContent = "";
    flechaEl.className = "text-2xl leading-none font-black select-none text-slate-400";
    return;
  }

  if (diff > 0) {
    flechaEl.textContent = "▲";
    flechaEl.className = "text-2xl leading-none font-black select-none text-emerald-600";
  } else {
    flechaEl.textContent = "▼";
    flechaEl.className = "text-2xl leading-none font-black select-none text-red-600";
  }
}

function aplicarFlechaTarjeta(flechaId, arr, idxObjetivo) {
  if (!arr || arr.length === 0 || idxObjetivo <= 0 || idxObjetivo >= arr.length) {
    aplicarFlechaDesdeDiferencia(flechaId, 0);
    return;
  }
  aplicarFlechaDesdeDiferencia(flechaId, arr[idxObjetivo] - arr[idxObjetivo - 1]);
}

function calcularAcumuladoMensualParaFlechas(mesSeleccionado, obra, matMap) {
  if (!/^\d{4}-\d{2}$/.test(mesSeleccionado)) return null;

  const mesesDisponibles = [...new Set([
    ...DB.asistencia.map(r => mesClave(r.Anio_Mes, r.Fecha)),
    ...DB.evangelismo.map(r => mesClave(r.Anio_Mes, r.Fecha))
  ].filter(m => /^\d{4}-\d{2}$/.test(m)))].sort();

  const idxActual = mesesDisponibles.indexOf(mesSeleccionado);
  if (idxActual <= 0) return null;
  const mesAnterior = mesesDisponibles[idxActual - 1];

  const resumirMes = (mClave) => {
    const asisM = DB.asistencia.filter(r => {
      if (mesClave(r.Anio_Mes, r.Fecha) !== mClave) return false;
      if (estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha))) return false;
      if (obra === "TODAS") return true;
      const obraOrigen = obtenerOrigenRegistroAsis(r, matMap);
      const sedeEfectiva = obtenerSedeAsistenciaNormalizada(r);
      return obraOrigen === obra || sedeEfectiva === obra;
    });

    const evangM = DB.evangelismo.filter(r => {
      if (mesClave(r.Anio_Mes, r.Fecha) !== mClave) return false;
      if (obra !== "TODAS" && normalizarObraTexto(r.Obra) !== obra) return false;
      return true;
    });

    const desgloseM = desglosarPresenciaEnRegistros(asisM, obra, matMap);
    const presMes = obra === "TODAS" ? desgloseM.propios : desgloseM.totalEnCampo;
    const evMes = evangM.reduce((a, b) => a + (Number(b.Evangelizados) || 0), 0);
    const trMes = evangM.reduce((a, b) => a + (Number(b.Tratados_Entregados) || 0), 0);

    return { presMes, evMes, trMes };
  };

  const actual = resumirMes(mesSeleccionado);
  const anterior = resumirMes(mesAnterior);

  return {
    diffPres: actual.presMes - anterior.presMes,
    diffEv: actual.evMes - anterior.evMes,
    diffTr: actual.trMes - anterior.trMes
  };
}

let presBullet = 0;
let habBullet = 0;
let pctBullet = 0;
let detalleBullet = "";

function calcularSalieronApoyarEnRegistros(regsActivos, obraFiltro, matMap) {
  const porDestino = new Map();
  let total = 0;

  (regsActivos || []).forEach(r => {
    if (!r || parsearCodigoAsistencia(r) !== 1) return;
    if (detectarNoSalioEnRegistro(r)) return;

    const origen = obtenerOrigenRegistroAsis(r, matMap);
    const sedeEf = obtenerSedeAsistenciaNormalizada(r);
    const usaVan = esRegistroPresenteEnVan(r);
    const destino = extraerDestinoVanEnRegistro(r) || sedeEf;

    if (obraFiltro && obraFiltro !== "TODAS") {
      if (origen === obraFiltro && sedeEf && sedeEf !== obraFiltro) {
        total += 1;
        const lbl = usaVan ? `Van → ${destino}` : destino;
        porDestino.set(lbl, (porDestino.get(lbl) || 0) + 1);
      }
    } else {
      if (origen && sedeEf && origen !== sedeEf) {
        total += 1;
        const lbl = usaVan ? `${origen} → ${destino} (Van)` : `${origen} → ${destino}`;
        porDestino.set(lbl, (porDestino.get(lbl) || 0) + 1);
      }
    }
  });

  const detalle = Array.from(porDestino.entries()).map(([lbl, cant]) => `${cant} ${lbl}`);
  return { total, detalle };
}

function pintarVistaDetalladaTarjeta1(datosDet) {
  const elAsis = document.getElementById("t1-det-asistencia-ef");
  const elFaltas = document.getElementById("t1-det-faltas-sub");
  const elApoyos = document.getElementById("t1-det-apoyos-llegan");
  const elApoyosSub = document.getElementById("t1-det-apoyos-sub");
  const elVisitas = document.getElementById("t1-det-visitas");
  const elSalieron = document.getElementById("t1-det-salieron");
  const elSalieronWrap = document.getElementById("t1-det-salieron-wrap");
  const elTotalEvang = document.getElementById("t1-det-total-evang");

  if (elAsis) elAsis.textContent = String(datosDet.asistenciaEfectiva);
  if (elFaltas) {
    elFaltas.textContent = `Just: ${datosDet.just} · Injust: ${datosDet.inj} · No salieron: ${datosDet.noSalieron}`;
  }
  if (elApoyos) elApoyos.textContent = String(datosDet.apoyosQueLlegan);
  if (elApoyosSub) {
    const txtApoyos = datosDet.apoyosDetalle.length > 0
      ? datosDet.apoyosDetalle.join(" • ")
      : "Sin apoyos que llegan";
    elApoyosSub.textContent = txtApoyos;
    elApoyosSub.title = txtApoyos;
  }
  if (elVisitas) elVisitas.textContent = String(datosDet.visitas);
  if (elSalieron) elSalieron.textContent = String(datosDet.salieronApoyar);
  if (elSalieronWrap) {
    elSalieronWrap.title = datosDet.salieronDetalle.length > 0
      ? datosDet.salieronDetalle.join(" • ")
      : "Ninguno salió a apoyar";
  }
  if (elTotalEvang) elTotalEvang.textContent = String(datosDet.totalEvangelizadores);
}

function obtenerAnioObjetivoDashboard(mes) {
  if (mes && /^\d{4}-\d{2}$/.test(String(mes).trim())) {
    return Number(String(mes).trim().slice(0, 4));
  }
  return new Date().getFullYear();
}

function calcularDeudaCuotasPorAnio(anioObjetivo, obra, matMap) {
  const selectObraEl = document.getElementById("filtro-obra");
  const textoObraSelect = selectObraEl && selectObraEl.options[selectObraEl.selectedIndex]
    ? selectObraEl.options[selectObraEl.selectedIndex].text.toLowerCase()
    : "";
  const esTodasLasObras = !obra || obra === "TODAS" || obra === "TODOS" || textoObraSelect.includes("todas");
  const obraFiltroNorm = !esTodasLasObras && typeof normalizarObraTexto === "function"
    ? normalizarObraTexto(obra)
    : String(obra || "").trim().toUpperCase();

  const montoCuotaMes = typeof MONTO_CUOTA_MENSUAL === "number" ? MONTO_CUOTA_MENSUAL : 2;
  const anioNum = Number(anioObjetivo) || new Date().getFullYear();
  const prefijoAnio = `${anioNum}-`;
  const hoy = new Date();
  const historialInact = Array.isArray(DB?.historialInactividad) ? DB.historialInactividad : [];

  const hermanosBase = (Array.isArray(DB?.matriculados) ? DB.matriculados : []).filter(m => {
    if (!m) return false;
    const idH = String(m.ID || m.ID_Hermano || m.Codigo || "").trim().toUpperCase();
    if (!idH) return false;

    if (!esTodasLasObras) {
      const obraMat = typeof normalizarObraTexto === "function"
        ? normalizarObraTexto(m.Obra || m.Congregacion || "")
        : String(m.Obra || m.Congregacion || "").trim().toUpperCase();
      if (obraMat && obraMat !== obraFiltroNorm) return false;
    }
    return true;
  });

  // Mapa de pagos del año seleccionado desde DB.cuota
  const pagadosAnio = new Set();
  const listaCuotas = Array.isArray(DB?.cuota) ? DB.cuota : (Array.isArray(DB?.cuotas) ? DB.cuotas : []);

  listaCuotas.forEach(c => {
    if (!c) return;
    const idH = String(c.ID_Hermano || c.ID || c.id_hermano || "").trim().toUpperCase();
    if (!idH) return;

    const rawPeriodo = String(c.Periodo || c.periodo || c.Anio_Mes || c.Mes || "").trim();
    const perIso = typeof normalizarFechaCuotaISO === "function"
      ? (normalizarFechaCuotaISO(rawPeriodo).slice(0, 7) || rawPeriodo.slice(0, 7))
      : rawPeriodo.slice(0, 7);

    if (!perIso.startsWith(prefijoAnio)) return;

    const estado = String(c.Estado_Pago || c.estado_pago || c.Estado || c.estado || "Pagado")
      .trim()
      .toLowerCase();
    const monto = Number(c.Monto_Soles ?? c.monto_soles ?? c.Monto ?? montoCuotaMes);
    const esAnulado = estado === "anulado" || estado === "a" || estado === "pendiente" || monto <= 0;
    const estaPagado = !esAnulado && (estado === "pagado" || estado === "p" || monto > 0);

    if (estaPagado) {
      pagadosAnio.add(`${idH}__${perIso}`);
    } else {
      pagadosAnio.delete(`${idH}__${perIso}`);
    }
  });

  let deudaTotalAnio = 0;

  hermanosBase.forEach(m => {
    const idH = String(m.ID || m.ID_Hermano || m.Codigo || "").trim().toUpperCase();

    if (typeof obtenerPeriodosExigiblesHermanoEnAnio === "function") {
      const exigibles = obtenerPeriodosExigiblesHermanoEnAnio(m, anioNum, historialInact, hoy);
      if (!Array.isArray(exigibles) || exigibles.length === 0) return;

      let pagadosExigibles = 0;
      exigibles.forEach(per => {
        if (pagadosAnio.has(`${idH}__${per}`)) pagadosExigibles++;
      });

      const mesesDebe = Math.max(0, exigibles.length - pagadosExigibles);
      deudaTotalAnio += mesesDebe * montoCuotaMes;
    }
  });

  return deudaTotalAnio;
}

function calcularMontoPorCobrarDashboard(mes, obra, matMap) {
  const anioObjetivo = obtenerAnioObjetivoDashboard(mes);
  const prefijoAnio = `${anioObjetivo}-`;
  const deudaCuota = calcularDeudaCuotasPorAnio(anioObjetivo, obra, matMap);
  let deudaMultas = 0;

  const selectObraEl = document.getElementById("filtro-obra");
  const textoObraSelect = selectObraEl && selectObraEl.options[selectObraEl.selectedIndex]
    ? selectObraEl.options[selectObraEl.selectedIndex].text.toLowerCase()
    : "";
  const esTodasLasObras = !obra || obra === "TODAS" || obra === "TODOS" || textoObraSelect.includes("todas");
  const obraFiltroNorm = !esTodasLasObras && typeof normalizarObraTexto === "function"
    ? normalizarObraTexto(obra)
    : String(obra || "").trim().toUpperCase();

  const listaMultas = Array.isArray(DB?.multasPolo) ? DB.multasPolo : (Array.isArray(DB?.multas) ? DB.multas : []);
  const idsSet = new Set(
    (Array.isArray(DB?.matriculados) ? DB.matriculados : []).map(m => String(m.ID || m.ID_Hermano || "").trim().toUpperCase())
  );

  listaMultas.forEach(mu => {
    if (!mu) return;

    // Filtrar multas del año seleccionado (si tienen fecha)
    const fMulta = typeof claveFecha === "function"
      ? claveFecha(mu.Fecha_Multa || mu.Fecha)
      : String(mu.Fecha_Multa || mu.Fecha || "");
    if (fMulta && !fMulta.startsWith(prefijoAnio)) return;

    const estado = String(mu.Estado_Pago || mu.Estado || "Pendiente").trim().toLowerCase();
    if (["pagado", "pagada", "cancelado", "cancelada", "anulado", "anulada"].includes(estado)) return;

    const idH = String(mu.ID_Hermano || mu.ID || "").trim().toUpperCase();
    if (!esTodasLasObras) {
      const matRef = matMap && typeof matMap.get === "function" ? matMap.get(idH) : null;
      const obraMu = typeof normalizarObraTexto === "function"
        ? normalizarObraTexto(mu.Obra || matRef?.Obra || "")
        : String(mu.Obra || matRef?.Obra || "").trim().toUpperCase();
      if (obraMu && obraMu !== obraFiltroNorm) return;
      if (!obraMu && idH && idsSet.size > 0 && !idsSet.has(idH)) return;
    }

    const monto = Number(mu.Monto ?? mu.Multa ?? 1);
    deudaMultas += Number.isFinite(monto) && monto > 0 ? monto : 1;
  });

  return {
    anioObjetivo,
    totalPorCobrar: deudaCuota + deudaMultas,
    deudaCuota,
    deudaMultas
  };
}

function actualizarTarjetaMontoPorCobrar(mes, obra, matMap) {
  const { anioObjetivo, totalPorCobrar, deudaCuota, deudaMultas } = calcularMontoPorCobrarDashboard(mes, obra, matMap);

  const elTotal = document.getElementById("kpi-monto-por-cobrar");
  const elCuota = document.getElementById("kpi-cobrar-cuota");
  const elMultas = document.getElementById("kpi-cobrar-multas");
  const elBadge = document.getElementById("kpi-cobrar-sub-periodo");

  if (elTotal) elTotal.textContent = `S/. ${totalPorCobrar.toFixed(2)}`;
  if (elCuota) elCuota.textContent = deudaCuota.toFixed(2);
  if (elMultas) elMultas.textContent = String(Math.round(deudaMultas));
  if (elBadge) elBadge.textContent = String(anioObjetivo);
}

function renderDashboard() {
  const mes = document.getElementById("filtro-mes").value;
  const fecha = document.getElementById("filtro-fecha").value;
  const obra = document.getElementById("filtro-obra").value;
  const matMap = construirMapaMatriculados();

  const asisKpi = DB.asistencia.filter(r => {
    const m = mesClave(r.Anio_Mes, r.Fecha);
    const f = claveFecha(r.Fecha);
    if (mes !== "TODOS" && m !== mes) return false;
    if (fecha !== "TODAS" && f !== fecha) return false;
    if (obra === "TODAS") return true;
    const obraOrigen = obtenerOrigenRegistroAsis(r, matMap);
    const sedeEfectiva = obtenerSedeAsistenciaNormalizada(r);
    return obraOrigen === obra || sedeEfectiva === obra;
  });

  const evangKpi = DB.evangelismo.filter(r => {
    const m = mesClave(r.Anio_Mes, r.Fecha);
    const f = claveFecha(r.Fecha);
    if (mes !== "TODOS" && m !== mes) return false;
    if (fecha !== "TODAS" && f !== fecha) return false;
    if (obra !== "TODAS" && normalizarObraTexto(r.Obra) !== obra) return false;
    return true;
  });

  const asisKpiActivos = asisKpi.filter(r => !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha)));

  const desgloseKpi = desglosarPresenciaEnRegistros(asisKpiActivos, obra, matMap);
  const presEfectivos = desgloseKpi.propios;
  const totalHermanosEnCampo = desgloseKpi.totalEnCampo;

  const asisOrigenObra = obra === "TODAS"
    ? asisKpiActivos
    : asisKpiActivos.filter(r => obtenerOrigenRegistroAsis(r, matMap) === obra);

  const just = asisOrigenObra.filter(r => parsearCodigoAsistencia(r) === 2).length;
  const inj = asisOrigenObra.filter(r => parsearCodigoAsistencia(r) === 0).length;

  const fechasKpi = [...new Set([
    ...asisKpi.map(r => claveFecha(r.Fecha)),
    ...evangKpi.map(r => claveFecha(r.Fecha))
  ].filter(Boolean))].sort();

  const vis = fechasKpi.reduce((acc, fIso) => acc + obtenerVisitasPorObraYFecha(fIso, obra), 0);

  const presentesBrutosBase = obra === "TODAS" ? totalHermanosEnCampo : presEfectivos;
  const totalReg = presentesBrutosBase + just + inj;
  const pct = totalReg > 0 ? Math.round((presentesBrutosBase / totalReg) * 100) : 0;

  const totEvang = evangKpi.reduce((acc, r) => acc + (Number(r.Evangelizados) || 0), 0);
  const totTrat = evangKpi.reduce((acc, r) => acc + (Number(r.Tratados_Entregados) || 0), 0);
  const activos = DB.matriculados.filter(m => normalizarEstado(m.Estado) === "Activo" && (obra === "TODAS" || normalizarObraTexto(m.Obra) === obra)).length;
  const cursoMetrics = calcularMetricasCursoPeriodo(mes, fecha, obra);

  const esModoMesTotalAdalpe = (fecha === "TODAS" && obra === "TODAS");
  const esModoMesObraEspecifica = (fecha === "TODAS" && obra !== "TODAS");
  const resumenApoyoAdalpe = construirResumenMensualTotalAdalpe(asisKpiActivos, matMap);

  const noSalieronEnSede = asisKpiActivos.filter(r => {
    if (!r || parsearCodigoAsistencia(r) !== 1 || !detectarNoSalioEnRegistro(r)) return false;
    if (obra === "TODAS") return true;
    return obtenerSedeAsistenciaNormalizada(r) === obra;
  }).length;

  const noSalieronPropiosEnObra = obra === "TODAS"
    ? 0
    : asisKpiActivos.filter(r => {
        if (!r || parsearCodigoAsistencia(r) !== 1 || !detectarNoSalioEnRegistro(r)) return false;
        return obtenerOrigenRegistroAsis(r, matMap) === obra && obtenerSedeAsistenciaNormalizada(r) === obra;
      }).length;

  const noSalieronEnSeleccion = noSalieronEnSede;

  const efectivosPropiosSalieron = Math.max(0, presEfectivos - noSalieronPropiosEnObra);
  const efectivosEnCampoSalieron = Math.max(0, totalHermanosEnCampo - noSalieronEnSeleccion);

  const salidosEfectivosBase = obra === "TODAS"
    ? efectivosEnCampoSalieron
    : efectivosPropiosSalieron;

  const apoyosQueLlegan = obra === "TODAS"
    ? desgloseKpi.apoyoTotal
    : Math.max(0, totalHermanosEnCampo - noSalieronEnSede - efectivosPropiosSalieron);

  const salidasInfo = calcularSalieronApoyarEnRegistros(asisKpiActivos, obra, matMap);

  const totalEvangelizadoresVista = esModoMesTotalAdalpe
    ? efectivosEnCampoSalieron
    : (efectivosPropiosSalieron + apoyosQueLlegan);

  // Visitas y "Salieron a apoyar" son solo informativos y no entran en el denominador de rendimientos
  const divisorHermanos = totalEvangelizadoresVista > 0 ? totalEvangelizadoresVista : salidosEfectivosBase;
  const promEvangPorPresente = divisorHermanos > 0 ? (totEvang / divisorHermanos).toFixed(1) : "0.0";
  const promTratadosPorHermano = divisorHermanos > 0 ? (totTrat / divisorHermanos).toFixed(1) : "0.0";

  const apoyoBadgeEl = document.getElementById("kpi-apoyo-detalle");
  if (apoyoBadgeEl) {
    apoyoBadgeEl.textContent = "";
    apoyoBadgeEl.title = "";
    apoyoBadgeEl.className = "hidden";
  }

  const hayVanEnKpi = (fecha !== "TODAS") && (obra !== "TODAS") && (desgloseKpi.enVan > 0);
  renderizarEtiquetaVanMisionera("badge-van-evang", hayVanEnKpi, "blue");
  renderizarEtiquetaVanMisionera("badge-van-tratados", hayVanEnKpi, "orange");

  const asisPeriodo = DB.asistencia.filter(r => {
    const m = mesClave(r.Anio_Mes, r.Fecha);
    if (mes !== "TODOS" && m !== mes) return false;
    if (obra === "TODAS") return true;
    const obraOrigen = obtenerOrigenRegistroAsis(r, matMap);
    const sedeEfectiva = obtenerSedeAsistenciaNormalizada(r);
    return obraOrigen === obra || sedeEfectiva === obra;
  });

  const evangPeriodo = DB.evangelismo.filter(r => {
    const m = mesClave(r.Anio_Mes, r.Fecha);
    if (mes !== "TODOS" && m !== mes) return false;
    if (obra !== "TODAS" && normalizarObraTexto(r.Obra) !== obra) return false;
    return true;
  });

  const groupKey = mes === "TODOS" ? "MES" : "FECHA";
  const coincideClave = (r, c) => (groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha)) === c;

  const claves = [...new Set([
    ...asisPeriodo.map(r => groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha)),
    ...evangPeriodo.map(r => groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha))
  ].filter(Boolean))].sort();

  const labels = claves.map(c => groupKey === "FECHA" ? fechaDMA(c) : c);

  const desglosesPorClave = claves.map(c => {
    const regsClave = DB.asistencia.filter(r => coincideClave(r, c));
    return desglosarPresenciaEnRegistros(regsClave, obra, matMap);
  });

  const seriePres = desglosesPorClave.map(d => d.propios);
  const serieVan = desglosesPorClave.map(d => d.enVan);
  const serieCong = desglosesPorClave.map(d => d.otraCongregacion);
  const serieTieneVan = desglosesPorClave.map(d => d.enVan > 0);

  const serieJust = claves.map(c => DB.asistencia.filter(r =>
    coincideClave(r, c) &&
    (obra === "TODAS" || obtenerOrigenRegistroAsis(r, matMap) === obra) &&
    !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha)) &&
    parsearCodigoAsistencia(r) === 2
  ).length);

  const serieInj = claves.map(c => DB.asistencia.filter(r =>
    coincideClave(r, c) &&
    (obra === "TODAS" || obtenerOrigenRegistroAsis(r, matMap) === obra) &&
    !estaInactivoEnFecha(String(r.ID_Hermano || "").trim(), claveFecha(r.Fecha)) &&
    parsearCodigoAsistencia(r) === 0
  ).length);

  const serieEv = claves.map(c => DB.evangelismo
    .filter(r => coincideClave(r, c) && (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra))
    .reduce((a, b) => a + (Number(b.Evangelizados) || 0), 0));

  const serieTr = claves.map(c => DB.evangelismo
    .filter(r => coincideClave(r, c) && (obra === "TODAS" || normalizarObraTexto(r.Obra) === obra))
    .reduce((a, b) => a + (Number(b.Tratados_Entregados) || 0), 0));

  const claveObjetivo = (groupKey === "FECHA" && fecha !== "TODAS")
    ? fecha
    : (claves[claves.length - 1] || "");
  const idxObjetivo = claveObjetivo ? claves.indexOf(claveObjetivo) : (claves.length - 1);

  if (fecha === "TODAS" && /^\d{4}-\d{2}$/.test(mes)) {
    const compMensual = calcularAcumuladoMensualParaFlechas(mes, obra, matMap);
    if (compMensual) {
      aplicarFlechaDesdeDiferencia("flecha-asistencia", compMensual.diffPres);
      aplicarFlechaDesdeDiferencia("flecha-evang", compMensual.diffEv);
      aplicarFlechaDesdeDiferencia("flecha-tratados", compMensual.diffTr);
    } else {
      aplicarFlechaDesdeDiferencia("flecha-asistencia", 0);
      aplicarFlechaDesdeDiferencia("flecha-evang", 0);
      aplicarFlechaDesdeDiferencia("flecha-tratados", 0);
    }
  } else {
    aplicarFlechaTarjeta("flecha-asistencia", seriePres, idxObjetivo);
    aplicarFlechaTarjeta("flecha-evang", serieEv, idxObjetivo);
    aplicarFlechaTarjeta("flecha-tratados", serieTr, idxObjetivo);
  }

  const calcularHabilitadosEnClave = (c) => {
    const fechaRef = groupKey === "FECHA"
      ? c
      : (DB.asistencia.filter(r => mesClave(r.Anio_Mes, r.Fecha) === c).map(r => claveFecha(r.Fecha)).sort().pop() || `${c}-28`);
    return DB.matriculados.filter(m =>
      (obra === "TODAS" || normalizarObraTexto(m.Obra) === obra) &&
      estaMatriculadoEnFecha(m, fechaRef) &&
      !estaInactivoEnFecha(m, fechaRef) &&
      !estaBloqueadoEnFecha(m, fechaRef)
    ).length;
  };

  const serieHabilitados = claves.map(calcularHabilitadosEnClave);
  const seriePctEfectiva = claves.map((c, idx) => {
    const hab = serieHabilitados[idx] || 0;
    const pVal = seriePres[idx] || 0;
    const base = hab > 0 ? hab : (pVal + (serieJust[idx] || 0) + (serieInj[idx] || 0));
    return base > 0 ? Math.round((pVal / base) * 100) : 0;
  });

  const sumaHabilitadosPeriodo = serieHabilitados.reduce((acc, v) => acc + (Number(v) || 0), 0);
  const habSemanaActual = (idxObjetivo >= 0 && serieHabilitados[idxObjetivo] !== undefined)
    ? (Number(serieHabilitados[idxObjetivo]) || 0)
    : activos;

  const detallesFechasObraMes = esModoMesObraEspecifica
    ? fechasKpi.map(fIso => calcularBaseYVanObraEnFecha(fIso, obra, matMap))
    : [];

  const sumaBaseObraMes = detallesFechasObraMes.reduce((acc, d) => acc + d.baseObraFecha, 0);
  const sumaPresentesPropiosMes = detallesFechasObraMes.reduce((acc, d) => acc + d.presentesPropios, 0);

  const numeradorEfectivoPropio = esModoMesObraEspecifica
    ? Math.max(0, (detallesFechasObraMes.length > 0 ? sumaPresentesPropiosMes : presEfectivos) - noSalieronPropiosEnObra)
    : salidosEfectivosBase;

  const numeradorT1 = numeradorEfectivoPropio;
  const totalBaseRegistrosAdalpe = presentesBrutosBase + just + inj;

  const denominadorBase = (fecha !== "TODAS")
    ? (habSemanaActual || activos || numeradorT1)
    : (sumaHabilitadosPeriodo > 0 ? sumaHabilitadosPeriodo : (activos || numeradorT1));

  const denominadorT1 = esModoMesTotalAdalpe
    ? (totalBaseRegistrosAdalpe > 0 ? totalBaseRegistrosAdalpe : Math.max(numeradorT1, denominadorBase))
    : (esModoMesObraEspecifica
      ? (sumaBaseObraMes > 0 ? sumaBaseObraMes : (denominadorBase > 0 ? denominadorBase : Math.max(numeradorT1, totalReg)))
      : Math.max(numeradorT1, denominadorBase));

  const pctDiagramaT1 = denominadorT1 > 0
    ? Math.min(100, Math.round((numeradorT1 / denominadorT1) * 100))
    : pct;

  const t1StdEl = document.getElementById("t1-layout-standard");
  const t1FootStdEl = document.getElementById("t1-footer-standard");
  const t1ObraMesEl = document.getElementById("t1-layout-obra-mes");
  const t1DetalladoEl = document.getElementById("t1-layout-detallado");

  const pintarAnilloT1 = (pctVal) => {
    const pctClamped = Math.max(0, Math.min(100, pctVal));
    const ringEl = document.getElementById("kpi-ring-om");
    if (ringEl) {
      const circunferencia = 2 * Math.PI * 34;
      const offset = circunferencia * (1 - pctClamped / 100);
      ringEl.setAttribute("stroke-dasharray", circunferencia.toFixed(2));
      ringEl.setAttribute("stroke-dashoffset", offset.toFixed(2));
    }
    document.getElementById("kpi-pct-om").textContent = `${pctClamped}%`;
    document.getElementById("kpi-frac-om").textContent = `${numeradorT1}/${denominadorT1}`;
  };

  if (esModoMesTotalAdalpe) {
    if (t1StdEl) t1StdEl.classList.add("hidden");
    if (t1FootStdEl) t1FootStdEl.classList.add("hidden");
    if (t1DetalladoEl) t1DetalladoEl.classList.add("hidden");
    if (t1ObraMesEl) {
      t1ObraMesEl.classList.remove("hidden");
      t1ObraMesEl.classList.add("flex");
    }

    document.getElementById("kpi-presentes-om").textContent = numeradorT1;

    const flechaStd = document.getElementById("flecha-asistencia");
    const flechaOm = document.getElementById("flecha-asistencia-om");
    if (flechaStd && flechaOm) {
      flechaOm.textContent = flechaStd.textContent;
      flechaOm.className = flechaStd.className;
    }

    pintarAnilloT1(pctDiagramaT1);

    const justOmEl = document.getElementById("kpi-just-om");
    const injOmEl = document.getElementById("kpi-injust-om");
    if (justOmEl) justOmEl.textContent = just;
    if (injOmEl) injOmEl.textContent = inj;

    const noSalWrapEl = document.getElementById("kpi-nosal-om-wrap");
    const noSalNumEl = document.getElementById("kpi-nosal-om");
    if (noSalWrapEl && noSalNumEl) {
      if (noSalieronEnSeleccion > 0) {
        noSalNumEl.textContent = noSalieronEnSeleccion;
        noSalWrapEl.classList.remove("hidden");
      } else {
        noSalNumEl.textContent = "0";
        noSalWrapEl.classList.add("hidden");
      }
    }

    const apoyoOmWrap = document.getElementById("kpi-apoyo-om-wrap");
    if (apoyoOmWrap) {
      apoyoOmWrap.title = resumenApoyoAdalpe.lineas.join(" • ");
      apoyoOmWrap.innerHTML = `<span class="font-bold text-sky-700">Visitas: <b id="kpi-visitas-om">${vis}</b></span>`;
      apoyoOmWrap.classList.remove("hidden");
    }
  } else {
    if (t1ObraMesEl) {
      t1ObraMesEl.classList.add("hidden");
      t1ObraMesEl.classList.remove("flex");
    }
    if (t1StdEl) t1StdEl.classList.add("hidden");
    if (t1FootStdEl) t1FootStdEl.classList.add("hidden");
    if (t1DetalladoEl) t1DetalladoEl.classList.remove("hidden");

    const apoyosDetalle = [];
    if (desgloseKpi.enVan > 0) apoyosDetalle.push(`${desgloseKpi.enVan} Van`);
    if (desgloseKpi.otraCongregacion > 0) apoyosDetalle.push(`${desgloseKpi.otraCongregacion} otra congregación`);

    pintarVistaDetalladaTarjeta1({
      asistenciaEfectiva: salidosEfectivosBase,
      just,
      inj,
      noSalieron: obra === "TODAS" ? noSalieronEnSeleccion : noSalieronPropiosEnObra,
      apoyosQueLlegan,
      apoyosDetalle,
      visitas: vis,
      salieronApoyar: salidasInfo.total,
      salieronDetalle: salidasInfo.detalle,
      totalEvangelizadores: totalEvangelizadoresVista
    });
  }

  document.getElementById("kpi-presentes").textContent = totalEvangelizadoresVista;
  const pctEl = document.getElementById("kpi-pct-asistencia");
  if (pctEl) {
    pctEl.textContent = "";
    pctEl.classList.add("hidden");
  }

  document.getElementById("kpi-evangelizados").textContent = totEvang;
  document.getElementById("kpi-tratados").textContent = totTrat;
  document.getElementById("kpi-just").textContent = just;
  document.getElementById("kpi-injust").textContent = inj;
  document.getElementById("kpi-visitas").textContent = vis;
  document.getElementById("kpi-activos").textContent = activos;

  const elPromEvPres = document.getElementById("kpi-prom-evang-presente");
  const elPromTrEv = document.getElementById("kpi-prom-tratados-evang");
  if (elPromEvPres) elPromEvPres.textContent = promEvangPorPresente;
  if (elPromTrEv) elPromTrEv.textContent = promTratadosPorHermano;
  actualizarTarjetaMontoPorCobrar(mes, obra, matMap);

  const elCursoPer = document.getElementById("kpi-en-curso-periodo");
  const elPromSem = document.getElementById("kpi-prom-semanas-curso");
  if (elCursoPer) elCursoPer.textContent = cursoMetrics.totalHermanos;
  if (elPromSem) elPromSem.textContent = cursoMetrics.promSemanas;

  const idxGrafica = idxObjetivo >= 0 ? idxObjetivo : (claves.length - 1);
  actualizarTextoLineaEstado("linea-estado-hermanos", seriePres, "presentes", idxGrafica, serieTieneVan);
  actualizarTextoLineaEstado("linea-estado-evang", serieEv, "evangelizados", idxGrafica, serieTieneVan);
  actualizarTextoLineaEstado("linea-estado-tratados", serieTr, "tratados", idxGrafica, serieTieneVan);

  chartVarHermanos = crearGraficoHermanosConApoyo("chart-var-hermanos", chartVarHermanos, seriePres, serieVan, serieCong, labels);
  chartVarEvang = crearGraficoLineaConApoyo("chart-var-evang", chartVarEvang, "Evangelizados", serieEv, "#2563eb", labels, serieTieneVan);
  chartVarTratados = crearGraficoLineaConApoyo("chart-var-tratados", chartVarTratados, "Tratados", serieTr, "#f97316", labels, serieTieneVan);

  const esTotalAdalpe = (obra === "TODAS");
  const serieBulletPresentes = esTotalAdalpe
    ? desglosesPorClave.map(d => d.totalEnCampo)
    : seriePres;

  const esVistaPuntual = (groupKey === "FECHA" && fecha !== "TODAS" && idxObjetivo >= 0);
  const sumaBulletPeriodo = serieBulletPresentes.reduce((acc, v) => acc + (Number(v) || 0), 0);

  presBullet = esVistaPuntual
    ? (serieBulletPresentes[idxObjetivo] || 0)
    : (esTotalAdalpe
      ? (sumaBulletPeriodo > 0 ? sumaBulletPeriodo : totalHermanosEnCampo)
      : (serieBulletPresentes.length > 0
        ? Math.round(serieBulletPresentes.reduce((a, b) => a + b, 0) / serieBulletPresentes.length)
        : presEfectivos));

  habBullet = esVistaPuntual
    ? (serieHabilitados[idxObjetivo] || activos || totalReg)
    : (esTotalAdalpe
      ? (sumaHabilitadosPeriodo > 0 ? sumaHabilitadosPeriodo : Math.max(presBullet, activos || totalReg))
      : (serieHabilitados.length > 0
        ? Math.round(serieHabilitados.reduce((a, b) => a + b, 0) / serieHabilitados.length)
        : (activos || totalReg)));

  pctBullet = habBullet > 0 ? Math.round((presBullet / habBullet) * 100) : pct;

  detalleBullet = esVistaPuntual
    ? `${presBullet} de ${habBullet} habilitados`
    : (esTotalAdalpe
      ? `Total: ${presBullet} de ${habBullet} hab.`
      : `Prom: ${presBullet} de ${habBullet} hab.`);

  const mesLabelTxt = mes === "TODOS" ? "Todo el Año 2026" : mes;
  const obraLabelTxt = obra === "TODAS" ? "Total ADALPE" : obra;
  const fechaLabelTxt = fecha === "TODAS" ? "Todas las semanas" : fechaDMA(fecha);

  sincronizarEstadoGraficosWeb({
    contextoTxt: `Obra: ${obraLabelTxt} • Periodo: ${mesLabelTxt} • Semana: ${fechaLabelTxt}`,
    labels: [...labels],
    seriePres: [...seriePres],
    serieVan: [...serieVan],
    serieCong: [...serieCong],
    serieTieneVan: [...serieTieneVan],
    serieJust: [...serieJust],
    serieInj: [...serieInj],
    serieEv: [...serieEv],
    serieTr: [...serieTr],
    seriePctEfectiva: [...seriePctEfectiva],
    presBullet,
    habBullet,
    pctBullet,
    detalleBullet
  });

  const donaEmpty = document.getElementById("dona-empty-msg");
  if (chartDona) chartDona.destroy();
  if (presBullet > 0 || habBullet > 0 || just > 0 || inj > 0 || vis > 0) {
    if (donaEmpty) donaEmpty.classList.add("hidden");
    chartDona = crearBulletAsistenciaEfectiva("chart-dona", null, presBullet, habBullet, pctBullet, detalleBullet);
  } else if (donaEmpty) {
    donaEmpty.classList.remove("hidden");
  }

  const valoresBarrasAsisPlugin = {
    id: "valoresBarrasAsisPlugin",
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const metaPres = chart.getDatasetMeta(1);
      if (!metaPres || !metaPres.data) return;
      ctx.save();
      ctx.font = "bold 10px sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      metaPres.data.forEach((bar, idx) => {
        const val = seriePres[idx] || 0;
        if (val > 0 && bar.height >= 16) {
          const yMid = (bar.base + bar.y) / 2;
          ctx.fillText(String(val), bar.x, yMid);
        }
      });
      ctx.restore();
    }
  };

  if (chartAsis) chartAsis.destroy();
  chartAsis = new Chart(document.getElementById("chart-asistencia"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        {
          type: "line",
          label: "% Efectiva",
          data: seriePctEfectiva,
          borderColor: "#0f172a",
          backgroundColor: "#0f172a",
          borderWidth: 2,
          pointRadius: 3.5,
          pointHoverRadius: 5,
          tension: 0.2,
          yAxisID: "y1",
          order: 0
        },
        {
          type: "bar",
          label: "Presentes",
          data: seriePres,
          backgroundColor: "#16a34a",
          borderRadius: 4,
          yAxisID: "y",
          order: 1
        },
        {
          type: "bar",
          label: "Justif.",
          data: serieJust,
          backgroundColor: "#f59e0b",
          borderRadius: 4,
          yAxisID: "y",
          order: 2
        },
        {
          type: "bar",
          label: "Injust.",
          data: serieInj,
          backgroundColor: "#dc2626",
          borderRadius: 4,
          yAxisID: "y",
          order: 3
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          stacked: true,
          grid: { display: false },
          ticks: { font: { size: 10, weight: "600" }, color: "#475569" }
        },
        y: {
          stacked: true,
          beginAtZero: true,
          position: "left",
          grid: { color: "rgba(148, 163, 184, 0.16)" },
          ticks: { precision: 0, font: { size: 10 }, color: "#475569" }
        },
        y1: {
          beginAtZero: true,
          min: 0,
          max: 100,
          position: "right",
          grid: { drawOnChartArea: false },
          ticks: {
            font: { size: 10, weight: "600" },
            color: "#0f172a",
            callback: (v) => `${v}%`
          }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: {
            boxWidth: 10,
            boxHeight: 10,
            padding: 10,
            font: { size: 10, weight: "600" }
          }
        },
        tooltip: {
          backgroundColor: "#0f172a",
          padding: 10,
          callbacks: {
            label: (ctx) => ctx.dataset.yAxisID === "y1"
              ? `${ctx.dataset.label}: ${ctx.parsed.y}%`
              : `${ctx.dataset.label}: ${ctx.parsed.y}`
          }
        }
      }
    },
    plugins: [valoresBarrasAsisPlugin]
  });

  chartEvang = crearGraficoTratadosBarrasYEvangLinea("chart-evangelismo", chartEvang, labels, serieTr, serieEv, false);
  renderizarGraficosCongregacionesVsCentral();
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

  const asisSemActivos = asisSem.filter(r => {
    const idH = String(r.ID_Hermano || "").trim();
    return estaMatriculadoEnFecha(idH, fechaTarget) && !estaInactivoEnFecha(idH, fechaTarget);
  });

  const matriculadosTotal = DB.matriculados.filter(m =>
    estaMatriculadoEnFecha(m, fechaTarget) &&
    !estaInactivoEnFecha(m, fechaTarget) &&
    !estaBloqueadoEnFecha(m, fechaTarget)
  ).length;
  const presentes = asisSemActivos.filter(r => parsearCodigoAsistencia(r) === 1);
  const noSalieronTotal = presentes.filter(r => detectarNoSalioEnRegistro(r)).length;
  const salieronTotal = Math.max(0, presentes.length - noSalieronTotal);

  const just = asisSemActivos.filter(r => parsearCodigoAsistencia(r) === 2).length;
  const injMarcadas = asisSemActivos.filter(r => parsearCodigoAsistencia(r) === 0).length;

  const registradosUnicos = new Set(asisSemActivos.map(r => String(r.ID_Hermano || "").trim())).size;
  const sinRegistrar = registradosUnicos < matriculadosTotal ? Math.max(0, matriculadosTotal - registradosUnicos) : 0;
  const faltasTotal = just + injMarcadas + sinRegistrar;

  const visitas = obtenerVisitasPorObraYFecha(fechaTarget, "TODAS");
  const matMap = construirMapaMatriculados();

  const detalleObras = OBRAS.map(obraCanon => {
    const enSede = presentes.filter(r => obtenerSedeAsistenciaNormalizada(r) === obraCanon);
    const totalSede = enSede.length;
    const noSalieronSede = enSede.filter(r => detectarNoSalioEnRegistro(r)).length;
    const efectivosSede = Math.max(0, totalSede - noSalieronSede);
    const salieronSede = enSede.filter(r => !detectarNoSalioEnRegistro(r));

    let propios = 0;
    let deOtraCong = 0;
    let enVanObra = 0;

    salieronSede.forEach(r => {
      const origen = obtenerOrigenRegistroAsis(r, matMap);
      const usaVan = esRegistroPresenteEnVan(r);
      if (usaVan) {
        enVanObra += 1;
      } else if (!origen || origen === obraCanon) {
        propios += 1;
      } else {
        deOtraCong += 1;
      }
    });

    const tieneDetalleExtra = deOtraCong > 0 || enVanObra > 0 || noSalieronSede > 0;
    const etiquetaObra = obraCanon === "Los Olivos" ? "LO (Central)" : obraCanon;

    const partesDetalle = [];
    if (tieneDetalleExtra) {
      partesDetalle.push(`${propios} propios`);
      if (deOtraCong > 0) partesDetalle.push(`${deOtraCong} congregación`);
      if (enVanObra > 0) partesDetalle.push(`${enVanObra} Van Misionera`);
      if (noSalieronSede > 0) partesDetalle.push(`-${noSalieronSede} no salieron`);
    }

    const lineaTxt = tieneDetalleExtra
      ? `- ${etiquetaObra}: ${efectivosSede} (${partesDetalle.join(" | ")})`
      : `- ${etiquetaObra}: ${efectivosSede}`;

    return {
      obraCanon,
      etiquetaObra,
      propios,
      totalSede,
      noSalieronSede,
      efectivosSede,
      deOtraCong,
      enVanObra,
      tieneDetalleExtra,
      partesDetalle,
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

  const textoPresentesCopia = noSalieronTotal > 0
    ? `${presentes.length} (Evangelizadores: ${salieronTotal} | no salieron ${pad2(noSalieronTotal)})`
    : `${presentes.length}`;

  window.resumenCopiar = `
ASISTENCIA GENERAL

Matriculados: ${matriculadosTotal}
Presentes total: ${textoPresentesCopia}
Faltas: ${faltasTotal} (justificadas ${pad2(just)})

ASISTENCIA POR OBRA:
${detalleObras.map(d => d.lineaTxt).join("\n")}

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
    <div class="py-0.5">
      <div class="flex justify-between text-emerald-700 font-bold">
        <span>Presentes total</span>
        <span>${pad2(presentes.length)}</span>
      </div>
      ${noSalieronTotal > 0 ? `
        <div class="flex justify-between items-center text-emerald-600/90 text-[11px] font-semibold pl-2 mt-0.5">
          <span>Evangelizadores (no salieron ${pad2(noSalieronTotal)})</span>
          <span class="font-bold text-emerald-700/90">${pad2(salieronTotal)}</span>
        </div>
      ` : ""}
    </div>
    <div class="flex justify-between text-red-700 font-bold"><span>Faltas</span><span>${pad2(faltasTotal)} (justificadas ${pad2(just)})</span></div>
    <div class="border-t border-slate-200 pt-1.5 space-y-1">
      <p class="text-[11px] font-extrabold text-slate-700 uppercase">Asistencia efectiva por obra:</p>
      ${detalleObras.map(d => `
        <div class="bg-slate-50/90 border border-slate-200/80 rounded px-2 py-1">
          <div class="flex justify-between items-center">
            <span class="font-semibold text-slate-800">${d.etiquetaObra}</span>
            <b>${pad2(d.efectivosSede)}</b>
          </div>
          ${d.tieneDetalleExtra ? `<p class="text-[10px] text-slate-500">${d.partesDetalle.join(" | ")}</p>` : ""}
        </div>
      `).join("")}
    </div>
    <div class="border-t border-slate-200 pt-1.5 space-y-0.5">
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
function detectarNoSalioEnRegistro(reg) {
  if (!reg) return false;
  const valDirecto = String(reg.No_Salio ?? reg.no_salio ?? "").trim().toUpperCase();
  if (["SI", "SÍ", "TRUE", "1", "YES"].includes(valDirecto)) return true;
  const obsNorm = extraerTextoObservacion(reg)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return /\bno\s+salio\b/.test(obsNorm);
}

function obtenerClasesBordeDerechoTarjeta(codigo) {
  if (codigo === 1) {
    return "bg-white border border-slate-200/90 border-l-[6px] border-l-emerald-600 hover:bg-emerald-50/20";
  }
  if (codigo === 2) {
    return "bg-amber-50/25 border border-amber-200/80 border-l-[6px] border-l-amber-500 hover:bg-amber-50/45";
  }
  if (codigo === 0) {
    return "bg-orange-50/25 border border-orange-200/80 border-l-[6px] border-l-orange-600 hover:bg-orange-50/45";
  }
  return "bg-white border border-slate-200/90 border-l-[6px] border-l-slate-300 hover:bg-slate-50";
}

function renderCuadrosSalioPoloHtml(idHermano, st, bloqueado) {
  const esPresente = st.codigo === 1;
  const noSalio = esPresente && Boolean(st.noSalio);
  const sinPolo = esPresente && Boolean(st.sinPolo);

  const renderCuadro = (campo, tituloLabel, marcadoX, onClickFn) => {
    if (!esPresente) {
      return `
        <div class="flex flex-col items-center select-none">
          <div class="w-7 h-7 md:w-8 md:h-8 rounded border border-slate-300 bg-slate-100 text-slate-400 font-extrabold text-xs flex items-center justify-center">
            –
          </div>
          <span class="text-[9px] font-semibold text-slate-400 mt-0.5 leading-none">${tituloLabel}</span>
        </div>
      `;
    }

    const boxCls = marcadoX
      ? "bg-red-50 border border-red-500 text-red-600 shadow-2xs"
      : "bg-white border border-slate-300 text-transparent hover:border-slate-400";

    const disabledAttr = bloqueado ? "disabled" : "";
    const cursorCls = bloqueado ? "cursor-default opacity-85" : "cursor-pointer active:scale-95 transition";

    return `
      <div class="flex flex-col items-center select-none">
        <button
          type="button"
          ${disabledAttr}
          onclick="${onClickFn}('${idHermano}')"
          aria-pressed="${marcadoX ? "true" : "false"}"
          title="${marcadoX ? `Quitar X de ${tituloLabel}` : `Marcar X en ${tituloLabel}`}"
          class="w-7 h-7 md:w-8 md:h-8 rounded font-black text-sm md:text-base flex items-center justify-center ${boxCls} ${cursorCls}">
          ${marcadoX ? "✕" : "·"}
        </button>
        <span class="text-[9px] font-bold ${marcadoX ? "text-red-700" : "text-slate-600"} mt-0.5 leading-none">${tituloLabel}</span>
      </div>
    `;
  };

  return `
    <div class="inline-flex items-start gap-1.5 shrink-0">
      ${renderCuadro("salio", "Salio", noSalio, "toggleNoSalio")}
      ${renderCuadro("polo", "Polo", sinPolo, "toggleSinPoloCuadro")}
    </div>
  `;
}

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

  DB.matriculados.filter(m => estaMatriculadoEnFecha(m, fecha) && !estaBloqueadoEnFecha(m, fecha) && !estaInactivoEnFecha(m, fecha)).forEach(m => {
    const found = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const codigoNormalizado = found ? parsearCodigoAsistencia(found) : null;
    const etiquetaSuspension = found && codigoNormalizado === null ? obtenerEtiquetaSuspension(found) : "";
    const esPresenteGuardado = codigoNormalizado === 1;

    const multaGuardada = (DB.multasPolo || []).some(mp =>
      String(mp.ID_Hermano || "").trim() === String(m.ID).trim() &&
      claveFecha(mp.Fecha_Multa) === fecha &&
      String(mp.Estado_Pago || "Pendiente").trim() === "Pendiente"
    );

    const noSalioGuardado = esPresenteGuardado && found ? detectarNoSalioEnRegistro(found) : false;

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
      noSalio: noSalioGuardado,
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
    if (!estaMatriculadoEnFecha(m, fecha) || estaInactivoEnFecha(m, fecha)) return false;
    const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
    return obraFiltro === "TODAS" || normalizarObraTexto(obraEnFecha) === obraFiltro;
  });
  const container = document.getElementById("lista-asistencia-body");
  if (container) {
    container.classList.remove("divide-y", "divide-slate-100");
    container.classList.add("space-y-2");
  }

  container.innerHTML = lista.map(m => {
    const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
    const bloqueadoHermano = estaBloqueadoEnFecha(m, fecha);
    const bloqueado = bloqueadoMes || bloqueadoHermano;
    const est = normalizarEstado(m.Estado);
    const fCursoTxt = claveFecha(m.Fecha_Curso) ? ` (desde ${fechaDMA(m.Fecha_Curso)})` : "";
    const badgeCurso = bloqueadoHermano
      ? (bloqueadoMes ? "" : `<span class="ml-1.5 text-[10px] font-extrabold bg-red-100 text-red-800 border border-red-300 px-2 py-0.5 rounded-full">En Curso${fCursoTxt}</span>`)
      : (est === "En Clases"
        ? `<span class="ml-1.5 text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">En Curso${fCursoTxt}</span>`
        : (esCandidatoCurso(m)
          ? `<span class="ml-1.5 text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded-full">Candidato a curso</span>`
          : ""));

    const sedeBase = obraEnFecha;
    const st = formState[m.ID] || {
      codigo: null,
      suspension: "",
      sinPolo: false,
      noSalio: false,
      enVan: false,
      sedeAsistencia: sedeBase
    };
    const esPresente = st.codigo === 1;
    const sedeActual = st.sedeAsistencia || sedeBase;
    const opcionesSede = OBRAS.includes(sedeBase) ? OBRAS : [sedeBase, ...OBRAS];

    const codigoVisual = bloqueadoHermano ? null : st.codigo;
    const bordeCardCls = obtenerClasesBordeDerechoTarjeta(codigoVisual);
    const cuadrosSalioPoloHtml = renderCuadrosSalioPoloHtml(m.ID, st, bloqueado);

    let controlesInferioresHtml = "";

    if (bloqueado) {
      const partesBloqueo = [];
      if (bloqueadoHermano) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-red-100 text-red-800 border border-red-300">En Curso</span>`);
      } else if (st.codigo === 1) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-emerald-600 text-white">Presente</span>`);
      } else if (st.codigo === 2) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-amber-500 text-white">Justif.</span>`);
      } else if (st.codigo === 0) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-orange-600 text-white">Injust.</span>`);
      } else if (st.suspension) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-cyan-100 text-cyan-900 border border-cyan-300">${st.suspension}</span>`);
      } else {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-400">Sin registro</span>`);
      }

      if (!bloqueadoHermano && esPresente && st.noSalio) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-red-100 text-red-800 border border-red-300">No salió</span>`);
      }
      if (!bloqueadoHermano && esPresente && st.sinPolo) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">Sin polo</span>`);
      }
      if (!bloqueadoHermano && esPresente && st.enVan) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-sky-100 text-sky-900 border border-sky-300">Van</span>`);
      }
      if (!bloqueadoHermano && esPresente && sedeActual && normalizarObraTexto(sedeActual) !== normalizarObraTexto(sedeBase)) {
        partesBloqueo.push(`<span class="px-2.5 py-1 rounded text-xs font-bold bg-indigo-100 text-indigo-900 border border-indigo-300">Sede: ${sedeActual}</span>`);
      }

      controlesInferioresHtml = partesBloqueo.join("");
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

      controlesInferioresHtml = `
        ${badgeSuspEdicion}
        <div class="inline-flex items-center gap-1.5">
          <button type="button" onclick="setCodigo('${m.ID}', 1)"
            class="px-2.5 py-1.5 rounded text-xs font-bold border transition ${st.codigo === 1 ? "bg-emerald-600 text-white border-transparent shadow-sm" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"}">
            Presente
          </button>
          <div class="hidden md:inline-flex">
            ${cuadrosSalioPoloHtml}
          </div>
        </div>
        <div class="inline-flex items-center gap-1.5">
          <button type="button" onclick="setCodigo('${m.ID}', 2)"
            class="px-2.5 py-1.5 rounded text-xs font-bold border transition ${st.codigo === 2 ? "bg-amber-500 text-white border-transparent shadow-sm" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"}">
            Justif.
          </button>
          <button type="button" onclick="setCodigo('${m.ID}', 0)"
            class="px-2.5 py-1.5 rounded text-xs font-bold border transition ${st.codigo === 0 ? "bg-orange-600 text-white border-transparent shadow-sm" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"}">
            Injust.
          </button>
        </div>
        ${controlesPresenteHtml}
      `;
    }

    return `
      <div class="px-3.5 sm:px-5 py-3 rounded-lg transition ${bordeCardCls}">
        <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          <div class="flex items-center justify-between gap-3 min-w-0 flex-1">
            <div class="min-w-0 flex items-center flex-wrap gap-y-0.5">
              <span class="text-xs font-mono text-slate-400 mr-2">${m.ID}</span>
              <span class="text-sm font-bold text-slate-800">${m.Nombres_Apellidos}</span>
              <span class="ml-2 text-[11px] text-slate-500">(${obraEnFecha})</span>
              ${badgeCurso}
            </div>

            <div class="md:hidden shrink-0">
              ${cuadrosSalioPoloHtml}
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 md:justify-end">
            ${bloqueado ? `<div class="hidden md:inline-flex">${cuadrosSalioPoloHtml}</div>` : ""}
            ${controlesInferioresHtml}
          </div>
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
    formState[id] = { codigo: null, suspension: "", sinPolo: false, noSalio: false, enVan: false, sedeAsistencia: sedeBase };
  }
  const nuevoCod = (formState[id].codigo === cod) ? null : cod;
  formState[id].codigo = nuevoCod;
  if (nuevoCod !== null) {
    formState[id].suspension = "";
  }
  if (nuevoCod !== 1) {
    formState[id].enVan = false;
    formState[id].noSalio = false;
    formState[id].sinPolo = false;
    formState[id].sedeAsistencia = sedeBase;
  } else if (!formState[id].sedeAsistencia) {
    formState[id].sedeAsistencia = sedeBase;
  }
  renderListaAsistencia();
}

function toggleNoSalio(id) {
  const fecha = claveFecha(document.getElementById("reg-fecha")?.value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado y no se puede modificar.`);
    return;
  }
  if (!formState[id] || formState[id].codigo !== 1) return;
  formState[id].noSalio = !formState[id].noSalio;
  renderListaAsistencia();
}

function toggleSinPoloCuadro(id) {
  const fecha = claveFecha(document.getElementById("reg-fecha")?.value);
  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado y no se puede modificar.`);
    return;
  }
  if (!formState[id] || formState[id].codigo !== 1) return;
  formState[id].sinPolo = !formState[id].sinPolo;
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
    formState[id] = { codigo: null, suspension: "", sinPolo: false, noSalio: false, enVan: false, sedeAsistencia: sedeBase };
  }
  formState[id].sinPolo = formState[id].codigo === 1 ? Boolean(checked) : false;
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
    formState[id] = { codigo: null, suspension: "", sinPolo: false, noSalio: false, enVan: false, sedeAsistencia: sedeBase };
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
    formState[id] = { codigo: null, suspension: "", sinPolo: false, noSalio: false, enVan: false, sedeAsistencia: sedeBase };
  }
  formState[id].sedeAsistencia = sedeElegida || sedeBase;
  renderListaAsistencia();
}

async function guardarSoloAsistencia() {
  const fecha = claveFecha(document.getElementById("reg-fecha")?.value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    alert("Selecciona una fecha de viernes válida antes de guardar.");
    return;
  }

  if (esMesCerrado(fecha)) {
    alert(`El mes ${fecha.substring(0, 7)} está cerrado. No se puede guardar asistencia para ${fechaDMA(fecha)}.`);
    return;
  }

  const obraFiltro = document.getElementById("reg-obra")?.value || "TODAS";
  const existentes = DB.asistencia.filter(a => claveFecha(a.Fecha) === fecha);

  const activosFiltrados = DB.matriculados.filter(m => {
    if (!estaMatriculadoEnFecha(m, fecha) || estaBloqueadoEnFecha(m, fecha) || estaInactivoEnFecha(m, fecha)) {
      return false;
    }
    const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
    const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
    return obraFiltro === "TODAS" || normalizarObraTexto(obraEnFecha) === normalizarObraTexto(obraFiltro);
  });

  // Solo enviar hermanos que tengan código marcado (0, 1, 2, 3) o etiqueta de suspensión
  const marcados = activosFiltrados.filter(m => {
    const st = formState[m.ID];
    if (!st) return false;
    const tieneCodigo = st.codigo !== null && st.codigo !== undefined && st.codigo !== "";
    const tieneSusp = Boolean(st.suspension);
    return tieneCodigo || tieneSusp;
  });

  if (marcados.length === 0) {
    alert("Marca al menos un hermano (Presente, Justif. o Injust.) antes de guardar.");
    return;
  }

  const btnIcono = document.getElementById("asis-btn-guardar-icono");
  const btnTop = document.getElementById("btn-guardar-asis");
  const textoBtnTopOriginal = btnTop ? btnTop.textContent : "";

  if (btnIcono) btnIcono.disabled = true;
  if (btnTop) {
    btnTop.disabled = true;
    btnTop.textContent = "Guardando...";
  }

  try {
    const registros = marcados.map(m => {
      const foundReg = existentes.find(e => String(e.ID_Hermano).trim() === String(m.ID).trim());
      const obraEnFecha = obtenerObraEnFecha(m, fecha, foundReg);
      const st = formState[m.ID] || {};
      const cod = (st.codigo !== null && st.codigo !== undefined && st.codigo !== "") ? Number(st.codigo) : "";
      const esPresente = cod === 1;
      const sedeAsis = esPresente ? (st.sedeAsistencia || obraEnFecha) : obraEnFecha;
      const enVan = esPresente ? Boolean(st.enVan) : false;
      const noSalio = esPresente ? Boolean(st.noSalio) : false;
      const sinPolo = esPresente ? Boolean(st.sinPolo) : false;

      const obsPartes = [];
      if (st.suspension) obsPartes.push(st.suspension);
      if (noSalio) obsPartes.push("No salió");
      if (sinPolo) obsPartes.push("Sin polo");
      if (enVan) obsPartes.push("Van");
      if (esPresente && sedeAsis && normalizarObraTexto(sedeAsis) !== normalizarObraTexto(obraEnFecha)) {
        obsPartes.push(`Sede: ${sedeAsis}`);
      }

      return {
        id_hermano: m.ID,
        nombre: m.Nombres_Apellidos,
        obra: obraEnFecha,
        codigo: cod,
        observacion: obsPartes.join(" • "),
        sede_asistencia: sedeAsis,
        en_van: enVan,
        no_salio: noSalio
      };
    });

    const multas = marcados
      .filter(m => Number(formState[m.ID]?.codigo) === 1 && Boolean(formState[m.ID]?.sinPolo))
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

    const respAsis = await enviarAccion({ action: "saveAsistencia", fecha, obraFiltro, registros });
    if (!respAsis || respAsis.status === "error") {
      return;
    }

    const respMultas = await enviarAccion({ action: "guardarMultasAsistencia", fecha, obraFiltro, multas });
    if (!respMultas || respMultas.status === "error") {
      return;
    }

    alert("¡Asistencia y multas por polo guardadas en Google Sheets!");
  } finally {
    if (btnIcono) btnIcono.disabled = false;
    if (btnTop) {
      btnTop.disabled = false;
      btnTop.textContent = textoBtnTopOriginal || "Guardar Asistencia del Viernes";
    }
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
   8. CONTROL DE CUOTAS (BASADO EN PESTAÑA 'Cuota')
   ========================================================= */
const MONTO_CUOTA_MENSUAL = 2;
const ANIO_INICIO_CUOTAS = 2026;
let cambiosCuotasPendientes = {}; // `${idHermano}__${periodo}` -> { idHermano, periodo, pagado, borrar, valorOriginal, fechaPago }
let mostrarInactivosSinSaldoCuotas = false;
let modoBorrarCuotasActivo = new Set();

function normalizarFechaCuotaISO(val) {
  if (!val) return "";
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(val).trim();
  const mIso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (mIso) return mIso[1];
  const mDma = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (mDma) return `${mDma[3]}-${mDma[2]}-${mDma[1]}`;
  return "";
}

function ultimoDiaDelMes(anioNum, mes1a12) {
  return new Date(anioNum, mes1a12, 0).getDate();
}

function periodoAFechaInicio(periodoStr) {
  return `${periodoStr}-01`;
}

function periodoAFechaFin(periodoStr) {
  const [y, m] = String(periodoStr).split("-").map(Number);
  const lastDay = ultimoDiaDelMes(y, m);
  return `${periodoStr}-${String(lastDay).padStart(2, "0")}`;
}

function rangoCubreMesCompleto(fIniRaw, fFinRaw, inicioMes, finMes) {
  const fIni = normalizarFechaCuotaISO(fIniRaw);
  const fFin = normalizarFechaCuotaISO(fFinRaw);
  if (!fIni) return false;
  if (fIni > inicioMes) return false;
  if (fFin) return fFin >= finMes;
  return fIni <= inicioMes;
}

function mesCubiertoInactividadCompleta(idHermano, periodoStr, historialInact, hermanoMat = null) {
  const idClean = String(idHermano || "").trim().toUpperCase();
  const inicioMes = periodoAFechaInicio(periodoStr);
  const finMes = periodoAFechaFin(periodoStr);

  const tramos = (historialInact || []).filter(h => {
    const idH = String(h.ID_Hermano || h.id_hermano || "").trim().toUpperCase();
    return idH && idH === idClean;
  });

  if (tramos.some(h => rangoCubreMesCompleto(
    h.Fecha_Inicio || h.fecha_inicio || h.desde,
    h.Fecha_Fin || h.fecha_fin || h.hasta,
    inicioMes,
    finMes
  ))) {
    return true;
  }

  const estadoActual = String(hermanoMat?.Estado || hermanoMat?.estado || "").trim().toLowerCase();
  if (estadoActual.includes("inactiv") && tramos.length === 0) {
    const fMat = normalizarFechaCuotaISO(hermanoMat?.Fecha_Matricula || hermanoMat?.fecha_matricula);
    if (!fMat || fMat <= finMes) {
      return true;
    }
  }

  return false;
}

/**
 * Evalúa si un mes calendario YYYY-MM es cobrable/exigible para el hermano.
 * Los hermanos "En Clases" / en curso SÍ pagan cuota.
 * Solo NO pagan si están inactivos TODO el mes calendario (o antes de matrícula / mes futuro).
 */
function evaluarMesCuota(hermanoMat, periodoStr, historialInact = [], fechaHoy = new Date()) {
  if (!/^\d{4}-\d{2}$/.test(String(periodoStr || ""))) {
    return { cobrable: false, motivo: "Periodo inválido" };
  }

  const [anioNum, mesNum] = periodoStr.split("-").map(Number);
  if (!Number.isFinite(anioNum) || anioNum < ANIO_INICIO_CUOTAS) {
    return { cobrable: false, motivo: "Anterior al inicio de cuotas" };
  }

  const anioHoy = fechaHoy.getFullYear();
  const mesHoy = fechaHoy.getMonth() + 1;
  if (anioNum > anioHoy || (anioNum === anioHoy && mesNum > mesHoy)) {
    return { cobrable: false, motivo: "Mes futuro" };
  }

  const finMes = periodoAFechaFin(periodoStr);

  const fMat = normalizarFechaCuotaISO(hermanoMat?.Fecha_Matricula || hermanoMat?.fecha_matricula);
  if (fMat && finMes < fMat) {
    return { cobrable: false, motivo: "Anterior a fecha de matrícula" };
  }

  const idH = String(hermanoMat?.ID || hermanoMat?.ID_Hermano || "").trim();

  if (mesCubiertoInactividadCompleta(idH, periodoStr, historialInact, hermanoMat)) {
    return { cobrable: false, motivo: "Mes completo en inactividad" };
  }

  return { cobrable: true, motivo: "Mes exigible" };
}

function obtenerPeriodosExigiblesHermanoEnAnio(hermanoMat, anioNum, historialInact, fechaHoy = new Date()) {
  if (!Number.isFinite(anioNum) || anioNum < ANIO_INICIO_CUOTAS) return [];
  const anioHoy = fechaHoy.getFullYear();
  const mesHoy = fechaHoy.getMonth() + 1;

  let maxMes = 0;
  if (anioNum < anioHoy) maxMes = 12;
  else if (anioNum === anioHoy) maxMes = mesHoy;
  else return [];

  const exigibles = [];
  for (let m = 1; m <= maxMes; m++) {
    const periodo = `${anioNum}-${String(m).padStart(2, "0")}`;
    if (evaluarMesCuota(hermanoMat, periodo, historialInact, fechaHoy).cobrable) {
      exigibles.push(periodo);
    }
  }
  return exigibles;
}

function construirFilasCuotasDesdeBD() {
  const matList = Array.isArray(DB.matriculados) ? DB.matriculados : [];
  const cuotaMovs = Array.isArray(DB.cuota) ? DB.cuota : [];

  const pagadosMap = new Map();
  const aniosSet = new Set([String(ANIO_INICIO_CUOTAS)]);

  cuotaMovs.forEach(mov => {
    const idH = String(mov.ID_Hermano || mov.id_hermano || "").trim().toUpperCase();
    const perRaw = String(mov.Periodo || mov.periodo || "").trim();
    const per = normalizarFechaCuotaISO(perRaw).slice(0, 7) || perRaw.slice(0, 7);
    const estado = String(mov.Estado_Pago || mov.estado_pago || mov.Estado || mov.estado || "Pagado")
      .trim()
      .toLowerCase();
    const monto = Number(mov.Monto_Soles ?? mov.monto_soles ?? MONTO_CUOTA_MENSUAL);

    if (!idH || !/^\d{4}-\d{2}$/.test(per)) return;

    const y = per.slice(0, 4);
    if (Number(y) >= ANIO_INICIO_CUOTAS) aniosSet.add(y);

    const key = `${idH}__${per}`;
    const esAnulado = estado === "anulado" || estado === "a" || estado === "pendiente" || monto <= 0;
    const estaPagado = !esAnulado && (estado === "pagado" || estado === "p" || monto > 0);
    pagadosMap.set(key, estaPagado);
  });

  const vistosIds = new Set();
  const filas = [];

  matList.forEach(m => {
    const idH = String(m.ID || m.ID_Hermano || "").trim().toUpperCase();
    if (!idH || vistosIds.has(idH)) return;
    vistosIds.add(idH);

    const filaObj = {
      ID_Hermano: idH,
      Nombres_Apellidos: String(m.Nombres_Apellidos || "").trim(),
      Obra: String(m.Obra || "").trim(),
      Estado_Actual: String(m.Estado || "Activo").trim(),
      Fecha_Matricula: String(m.Fecha_Matricula || "").trim()
    };

    Array.from(aniosSet).forEach(anioStr => {
      for (let i = 1; i <= 12; i++) {
        const per = `${anioStr}-${String(i).padStart(2, "0")}`;
        filaObj[per] = pagadosMap.get(`${idH}__${per}`) ? "P" : "";
      }
    });

    filas.push(filaObj);
  });

  return { filas, aniosDisponibles: Array.from(aniosSet).sort() };
}

function poblarSelectorAnioCuotas(aniosExtra = []) {
  const sel = document.getElementById("cuotas-filtro-anio");
  if (!sel) return;

  const setAnios = new Set([String(ANIO_INICIO_CUOTAS), ...aniosExtra]);
  (PERIODOS_CUOTAS || []).forEach(p => {
    const y = String(p || "").slice(0, 4);
    if (/^\d{4}$/.test(y) && Number(y) >= ANIO_INICIO_CUOTAS) setAnios.add(y);
  });

  const anios = Array.from(setAnios).sort();
  const anioActualStr = String(new Date().getFullYear());
  const prev = sel.value;

  sel.innerHTML = anios.map(a => `<option value="${a}">${a}</option>`).join("");

  if (prev && anios.includes(prev)) {
    sel.value = prev;
  } else if (anios.includes(anioActualStr)) {
    sel.value = anioActualStr;
  } else {
    sel.value = anios[anios.length - 1] || String(ANIO_INICIO_CUOTAS);
  }
}

function actualizarBadgePendientesCuotas() {
  const badge = document.getElementById("badge-cuotas-pendientes");
  const btn = document.getElementById("btn-guardar-cuotas");
  const btnModoBorrar = document.getElementById("btn-modo-borrar-cuotas");
  const totalPend = Object.keys(cambiosCuotasPendientes).length;

  if (badge) {
    if (totalPend > 0) {
      badge.textContent = String(totalPend);
      badge.classList.remove("hidden");
      badge.classList.add("flex");
    } else {
      badge.textContent = "0";
      badge.classList.add("hidden");
      badge.classList.remove("flex");
    }
  }
  if (btn) {
    btn.title = totalPend > 0
      ? `Guardar ${totalPend} cambio(s) de cuotas`
      : "Guardar cambios de cuotas";
  }
  if (btnModoBorrar) {
    if (modoBorrarCuotasActivo) {
      btnModoBorrar.classList.add("bg-red-600", "text-white", "border-red-700");
      btnModoBorrar.classList.remove("bg-white", "text-red-700", "border-red-200");
      btnModoBorrar.title = "Modo quitar pago activo: haz clic en meses pagados (P) para marcarlos a borrar y luego guarda";
    } else {
      btnModoBorrar.classList.remove("bg-red-600", "text-white", "border-red-700");
      btnModoBorrar.classList.add("bg-white", "text-red-700", "border-red-200");
      btnModoBorrar.title = "Activar modo quitar/borrar pagos seleccionados";
    }
  }
}

function toggleModoBorrarCuota() {
  modoBorrarCuotasActivo = !modoBorrarCuotasActivo;
  actualizarBadgePendientesCuotas();
}

function renderCuotas() {
  const { filas, aniosDisponibles } = construirFilasCuotasDesdeBD();
  poblarSelectorAnioCuotas(aniosDisponibles);
  actualizarBadgePendientesCuotas();

  const selObra = document.getElementById("cuotas-filtro-obra");
  const selAnio = document.getElementById("cuotas-filtro-anio");
  const inpBuscar = document.getElementById("cuotas-buscar-hermano");
  const chkInactCero = document.getElementById("cuotas-mostrar-inactivos-cero");

  if (chkInactCero) {
    mostrarInactivosSinSaldoCuotas = Boolean(chkInactCero.checked);
  }

  const obraFiltro = selObra ? selObra.value : "TODAS";
  const anioStr = selAnio ? selAnio.value : String(ANIO_INICIO_CUOTAS);
  const anioNum = Number(anioStr) || ANIO_INICIO_CUOTAS;
  const qBusq = typeof normalizarBusquedaTexto === "function"
    ? normalizarBusquedaTexto(inpBuscar?.value || "")
    : String(inpBuscar?.value || "").toLowerCase().trim();

  const periodosAnio = Array.from({ length: 12 }, (_, idx) => {
    const mm = String(idx + 1).padStart(2, "0");
    return `${anioStr}-${mm}`;
  });

  const theadRow = document.getElementById("cuotas-thead-row");
  if (theadRow) {
    theadRow.innerHTML =
      `<th class="px-3 py-2.5 sticky left-0 bg-slate-800 z-10 whitespace-nowrap">Hermano</th>` +
      periodosAnio.map(p => `<th class="px-1.5 py-2.5 text-center whitespace-nowrap">${p.slice(5)}</th>`).join("") +
      `<th class="px-2.5 py-2.5 text-right whitespace-nowrap">Pagado</th>` +
      `<th class="px-2.5 py-2.5 text-right whitespace-nowrap">Debe</th>`;
  }

  const historialInact = Array.isArray(DB.historialInactividad) ? DB.historialInactividad : [];
  const matPorId = new Map((DB.matriculados || []).map(m => [
    String(m.ID || m.ID_Hermano || "").trim().toUpperCase(),
    m
  ]));

  const hoy = new Date();

  const filasPreparadas = filas.map(c => {
    const idH = String(c.ID_Hermano || "").trim().toUpperCase();
    const matInfo = matPorId.get(idH) || {
      ID: idH,
      Nombres_Apellidos: c.Nombres_Apellidos,
      Obra: c.Obra,
      Estado: c.Estado_Actual,
      Fecha_Matricula: c.Fecha_Matricula
    };

    const estadoActualLower = String(matInfo.Estado || c.Estado_Actual || "").trim().toLowerCase();
    const esInactivoActual = estadoActualLower.includes("inactiv");

    const exigiblesSet = new Set(
      obtenerPeriodosExigiblesHermanoEnAnio(matInfo, anioNum, historialInact, hoy)
    );

    let countP = 0;
    let countExigiblePagado = 0;

    const detalleMeses = periodosAnio.map(p => {
      const evalMes = evaluarMesCuota(matInfo, p, historialInact, hoy);
      const esCobrable = evalMes.cobrable;

      const estadoInicialPagado = String(c[p] || "").trim().toUpperCase() === "P";
      const keyPend = `${idH}__${p}`;
      const pendObj = cambiosCuotasPendientes[keyPend];
      const marcadoParaBorrar = cuotasMarcadasParaQuitar.has(keyPend);
      const isPaid = marcadoParaBorrar ? true : (pendObj ? Boolean(pendObj.pagado) : estadoInicialPagado);
      const esPendiente = Boolean(pendObj) || marcadoParaBorrar;

      if (isPaid && !marcadoParaBorrar) {
        countP++;
        if (exigiblesSet.has(p)) countExigiblePagado++;
      }

      const congeladoInactivoPagado = esInactivoActual && estadoInicialPagado;
      const noPaga = !esCobrable && !isPaid;

      return {
        periodo: p,
        isPaid,
        esPendiente,
        marcadoParaBorrar,
        congeladoInactivoPagado,
        noPaga,
        motivo: evalMes.motivo
      };
    });

    const pagadoMonto = countP * MONTO_CUOTA_MENSUAL;
    const mesesAdeudados = Math.max(0, exigiblesSet.size - countExigiblePagado);
    const deudaMonto = mesesAdeudados * MONTO_CUOTA_MENSUAL;
    const totalSaldo = pagadoMonto + deudaMonto;

    const ocultarPorInactivoCero = esInactivoActual && totalSaldo === 0 && !mostrarInactivosSinSaldoCuotas;

    return {
      ...c,
      ID_Hermano: idH,
      esInactivoActual,
      detalleMeses,
      pagadoMonto,
      deudaMonto,
      ocultarPorInactivoCero
    };
  });

  const filasFiltradas = filasPreparadas.filter(c => {
    if (c.ocultarPorInactivoCero) return false;

    const obraNorm = typeof normalizarObraTexto === "function"
      ? (normalizarObraTexto(c.Obra) || String(c.Obra || "").trim())
      : String(c.Obra || "").trim();
    if (obraFiltro !== "TODAS" && obraNorm !== obraFiltro) return false;

    if (qBusq) {
      const nombreNorm = typeof normalizarBusquedaTexto === "function"
        ? normalizarBusquedaTexto(c.Nombres_Apellidos || "")
        : String(c.Nombres_Apellidos || "").toLowerCase();
      const idNorm = typeof normalizarBusquedaTexto === "function"
        ? normalizarBusquedaTexto(c.ID_Hermano || "")
        : String(c.ID_Hermano || "").toLowerCase();
      if (!nombreNorm.includes(qBusq) && !idNorm.includes(qBusq)) return false;
    }
    return true;
  });

  let totalRecaudadoAnio = 0;
  let totalDeudaAnio = 0;

  const tbody = document.getElementById("cuotas-tbody");
  const mobileList = document.getElementById("cuotas-mobile-list");

  if (filasFiltradas.length === 0) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="15" class="px-4 py-6 text-center text-slate-500">No hay registros de cuotas para este filtro.</td></tr>`;
    }
    if (mobileList) {
      mobileList.innerHTML = `<div class="bg-white p-4 rounded-xl border border-slate-200 text-center text-xs text-slate-500">No hay registros de cuotas para este filtro.</div>`;
    }
  } else {
    const rowsHtml = [];
    const cardsHtml = [];

    filasFiltradas.forEach(c => {
      const idH = c.ID_Hermano;
      const pagadoMonto = c.pagadoMonto;
      const deudaMonto = c.deudaMonto;

      totalRecaudadoAnio += pagadoMonto;
      totalDeudaAnio += deudaMonto;

      const tableCells = c.detalleMeses.map(m => {
        if (m.noPaga) {
          return `
            <td class="px-1 py-1.5 text-center">
              <button type="button" disabled
                title="${m.periodo} • No paga (${m.motivo})"
                class="w-7 h-7 rounded font-black text-red-600 bg-red-50/70 border border-red-200/80 cursor-not-allowed">
                ✕
              </button>
            </td>
          `;
        }

        if (m.congeladoInactivoPagado) {
          return `
            <td class="px-1 py-1.5 text-center">
              <button type="button" disabled
                title="${m.periodo} • Pagado congelado (hermano inactivo)"
                class="w-7 h-7 rounded font-bold bg-emerald-600/85 text-white border border-emerald-700 cursor-not-allowed opacity-90">
                P
              </button>
            </td>
          `;
        }

        const btnCls = m.marcadoParaBorrar
          ? "bg-red-600 text-white hover:bg-red-700 ring-2 ring-red-400"
          : (m.isPaid
              ? "bg-emerald-600 text-white hover:bg-emerald-700"
              : "bg-slate-100 text-slate-400 hover:bg-slate-200");

        const textoCelda = m.marcadoParaBorrar ? "P" : (m.isPaid ? "P" : "·");
        const tipEstado = m.marcadoParaBorrar
          ? "Seleccionado en rojo para quitar pago"
          : (m.isPaid ? "Pagado (clic para marcar en rojo)" : "Pendiente");

        return `
          <td class="px-1 py-1.5 text-center">
            <button type="button" onclick="toggleCuota('${idH}', '${m.periodo}', ${!m.isPaid}, event)"
              title="${m.periodo} (${tipEstado})"
              class="w-7 h-7 rounded font-bold transition ${btnCls}">
              ${textoCelda}
            </button>
          </td>
        `;
      }).join("");

      const mobileMeses = c.detalleMeses.map(m => {
        const mesLabel = String(Number(m.periodo.slice(5)));

        if (m.noPaga) {
          return `
            <button type="button" disabled
              title="${m.periodo} • No paga (${m.motivo})"
              class="flex items-center justify-center py-1.5 rounded-md border border-red-200 bg-red-50 text-red-600 text-[13px] font-black leading-none cursor-not-allowed">
              <span>✕</span>
            </button>
          `;
        }

        if (m.congeladoInactivoPagado) {
          return `
            <button type="button" disabled
              title="${m.periodo} • Pagado congelado (hermano inactivo)"
              class="flex items-center justify-center py-1.5 rounded-md border border-emerald-700 bg-emerald-600/85 text-white text-[13px] font-black leading-none cursor-not-allowed opacity-90">
              <span>${mesLabel}</span>
            </button>
          `;
        }

        const boxCls = m.marcadoParaBorrar
          ? "bg-red-600 text-white border-red-700 ring-2 ring-red-400"
          : (m.isPaid
              ? "bg-emerald-600 text-white border-emerald-700"
              : "bg-slate-50 text-slate-600 border-slate-200");

        return `
          <button type="button" onclick="toggleCuota('${idH}', '${m.periodo}', ${!m.isPaid}, event)"
            title="${m.periodo} (${m.marcadoParaBorrar ? "Marcado en rojo para borrar" : (m.isPaid ? "Pagado" : "Pendiente")})"
            class="flex items-center justify-center py-1.5 rounded-md border text-[13px] font-black leading-none transition ${boxCls}">
            <span>${mesLabel}</span>
          </button>
        `;
      }).join("");

      const badgeInact = c.esInactivoActual
        ? `<span class="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-200 text-slate-600">Inactivo</span>`
        : "";

      rowsHtml.push(`
        <tr class="hover:bg-slate-50">
          <td class="px-3 py-2 font-semibold sticky left-0 bg-white z-10 whitespace-nowrap">${c.Nombres_Apellidos}${badgeInact}</td>
          ${tableCells}
          <td class="px-2.5 py-2 text-right font-bold text-emerald-700 whitespace-nowrap">S/ ${pagadoMonto.toFixed(2)}</td>
          <td class="px-2.5 py-2 text-right font-bold ${deudaMonto > 0 ? "text-red-700" : "text-slate-400"} whitespace-nowrap">S/ ${deudaMonto.toFixed(2)}</td>
        </tr>
      `);

      cardsHtml.push(`
        <div class="bg-white rounded-xl border border-slate-200 p-2.5 shadow-2xs space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-xs text-slate-800 truncate">${c.Nombres_Apellidos}${badgeInact}</span>
            <div class="flex items-center gap-2.5 shrink-0 text-xs font-extrabold">
              <span class="text-emerald-700" title="Pagado">S/ ${pagadoMonto.toFixed(2)}</span>
              <span class="${deudaMonto > 0 ? "text-red-700" : "text-slate-400"}" title="Deuda">S/ ${deudaMonto.toFixed(2)}</span>
            </div>
          </div>
          <div class="grid grid-cols-6 gap-1">
            ${mobileMeses}
          </div>
        </div>
      `);
    });

    if (tbody) tbody.innerHTML = rowsHtml.join("");
    if (mobileList) mobileList.innerHTML = cardsHtml.join("");
  }

  const lblRec = document.getElementById("label-recaudado-anio");
  const lblDeu = document.getElementById("label-deuda-anio");
  const valRec = document.getElementById("total-recaudado-global");
  const valDeu = document.getElementById("total-deuda-anio");

  if (lblRec) lblRec.textContent = `Recaudado ${anioStr}`;
  if (lblDeu) lblDeu.textContent = `Deuda ${anioStr}`;
  if (valRec) valRec.textContent = `S/ ${totalRecaudadoAnio.toFixed(2)}`;
  if (valDeu) valDeu.textContent = `S/ ${totalDeudaAnio.toFixed(2)}`;
}

let cuotasMarcadasParaQuitar = new Set();

function toggleCuota(idHermano, periodo, pagado, ev = null) {
  const idClean = String(idHermano || "").trim().toUpperCase();
  const { filas } = construirFilasCuotasDesdeBD();
  const row = filas.find(c => String(c.ID_Hermano || "").trim().toUpperCase() === idClean);
  if (!row) return;

  const historialInact = Array.isArray(DB.historialInactividad) ? DB.historialInactividad : [];
  const matInfo = (DB.matriculados || []).find(
    m => String(m.ID || m.ID_Hermano || "").trim().toUpperCase() === idClean
  ) || row;

  const estadoActualLower = String(matInfo.Estado || row.Estado_Actual || "").trim().toLowerCase();
  const esInactivoActual = estadoActualLower.includes("inactiv");
  const estadoInicialPagado = String(row[periodo] || "").trim().toUpperCase() === "P";

  if (esInactivoActual && estadoInicialPagado) {
    return;
  }

  const key = `${idClean}__${periodo}`;
  const hoyIso = new Date().toISOString().slice(0, 10);

  if (estadoInicialPagado) {
    if (cuotasMarcadasParaQuitar.has(key)) {
      cuotasMarcadasParaQuitar.delete(key);
    } else {
      cuotasMarcadasParaQuitar.add(key);
    }
    if (typeof actualizarBadgePendientesCuotas === "function") actualizarBadgePendientesCuotas();
    renderCuotas();
    return;
  }

  const evalMes = evaluarMesCuota(matInfo, periodo, historialInact, new Date());
  const nuevoPagado = Boolean(pagado);
  if (!evalMes.cobrable && nuevoPagado) {
    return;
  }

  if (!nuevoPagado) {
    delete cambiosCuotasPendientes[key];
  } else {
    cambiosCuotasPendientes[key] = {
      idHermano: idClean,
      periodo,
      pagado: true,
      borrar: false,
      valorOriginal: false,
      fechaPago: hoyIso
    };
  }

  if (typeof actualizarBadgePendientesCuotas === "function") actualizarBadgePendientesCuotas();
  renderCuotas();
}

async function guardarCambiosCuotas() {
  const entries = Object.entries(cambiosCuotasPendientes).filter(
    ([, item]) => !item.borrar && Boolean(item.pagado)
  );

  if (entries.length === 0) {
    alert("No hay pagos nuevos seleccionados para guardar.");
    return;
  }

  const btn = document.getElementById("btn-guardar-cuotas");
  if (btn) btn.disabled = true;

  let huboError = false;
  for (const [key, item] of entries) {
    const resp = await enviarAccion({
      action: "toggleCuota",
      id_hermano: item.idHermano,
      periodo: item.periodo,
      pagado: true,
      borrar: false,
      fecha_pago: item.fechaPago
    });
    if (resp && resp.status === "error") {
      huboError = true;
      break;
    }
    delete cambiosCuotasPendientes[key];
  }

  if (btn) btn.disabled = false;
  if (typeof actualizarBadgePendientesCuotas === "function") actualizarBadgePendientesCuotas();

  if (!huboError) {
    if (typeof cargarDatos === "function") {
      await cargarDatos();
    } else {
      renderCuotas();
    }
    alert("¡Pagos guardados correctamente!");
  }
}

async function quitarPagosSeleccionadosCuotas() {
  const listaQuitar = Array.from(cuotasMarcadasParaQuitar).map(key => {
    const idx = key.indexOf("__");
    return {
      key,
      idHermano: key.slice(0, idx),
      periodo: key.slice(idx + 2)
    };
  });

  if (listaQuitar.length === 0) {
    alert("Haz clic en un mes pagado (P) para marcarlo en rojo y luego pulsa 'Quitar pago'.");
    return;
  }

  const btnQuitar = document.getElementById("btn-modo-borrar-cuotas");
  if (btnQuitar) btnQuitar.disabled = true;

  let huboError = false;
  for (const item of listaQuitar) {
    const resp = await enviarAccion({
      action: "toggleCuota",
      id_hermano: item.idHermano,
      periodo: item.periodo,
      pagado: false,
      borrar: true,
      fecha_pago: ""
    });
    if (resp && resp.status === "error") {
      huboError = true;
      break;
    }
    cuotasMarcadasParaQuitar.delete(item.key);
    delete cambiosCuotasPendientes[item.key];
  }

  if (btnQuitar) btnQuitar.disabled = false;
  if (typeof actualizarBadgePendientesCuotas === "function") actualizarBadgePendientesCuotas();

  if (!huboError) {
    if (typeof cargarDatos === "function") {
      await cargarDatos();
    } else {
      renderCuotas();
    }
    alert("¡Pago(s) eliminado(s) de la base de datos!");
  }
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
  const rawFechaMat = pickerFechaMatricula && pickerFechaMatricula.selectedDates && pickerFechaMatricula.selectedDates[0]
    ? fechaLocalIso(pickerFechaMatricula.selectedDates[0])
    : (document.getElementById("nuevo-fecha-matricula")?.value || "");
  const fecha_matricula = claveFecha(rawFechaMat);

  if (!nombre) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha_matricula)) {
    alert("Selecciona un viernes válido para la fecha de matrícula.");
    return;
  }

  document.getElementById("nuevo-nombre").value = "";
  await enviarAccion({ action: "addHermano", nombre, obra, fecha_matricula });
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

function crearGraficoCongregacionesVsCentral(canvasId, instanceRef, tituloSerieLinea, labelsArr, seriesCong4, lineaCentralDiaArr, colorLineaHex, areaLineaRgba, esPopup = false) {
  if (instanceRef) instanceRef.destroy();
  const canvasEl = document.getElementById(canvasId);
  if (!canvasEl) return null;

  const safeLabels = Array.isArray(labelsArr) ? labelsArr : [];
  const safeCentralDia = Array.isArray(lineaCentralDiaArr) ? lineaCentralDiaArr.map(v => Number(v) || 0) : [];

  const congDefs = [
    { key: "NA", label: "NA", color: "#0284c7" },
    { key: "LH", label: "LH", color: "#059669" },
    { key: "SJL", label: "SJL", color: "#d97706" },
    { key: "Belaunde", label: "Belaunde", color: "#ea580c" }
  ];

  const safeCongSeries = congDefs.map(def => {
    const arr = Array.isArray(seriesCong4?.[def.key]) ? seriesCong4[def.key].map(v => Number(v) || 0) : safeLabels.map(() => 0);
    return { ...def, data: arr };
  });

  const totalesApilados = safeLabels.map((_, idx) =>
    safeCongSeries.reduce((sum, s) => sum + (s.data[idx] || 0), 0)
  );

  const esEscritorio = !window.matchMedia || window.matchMedia("(min-width: 768px)").matches;
  const fontEtiqueta = esEscritorio ? (esPopup ? "700 12px sans-serif" : "700 11px sans-serif") : "700 10px sans-serif";
  const fontTick = esEscritorio ? (esPopup ? 12 : 11) : 10;
  const fontLegend = esEscritorio ? (esPopup ? 12 : 11) : 10;

  const suggestedMax = calcularTechoEjeY([...totalesApilados, ...safeCentralDia], esPopup);
  const stepSizeY = suggestedMax <= 10 ? 1 : (suggestedMax <= 20 ? 2 : (suggestedMax <= 50 ? 10 : (suggestedMax <= 100 ? 20 : 50)));

  const etiquetasEjecutivasPlugin = {
    id: "etiquetasCongVsCentral_" + canvasId,
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const numCong = safeCongSeries.length;
      const metaCentral = chart.getDatasetMeta(numCong);

      ctx.save();
      ctx.font = fontEtiqueta;
      ctx.textAlign = "center";

      if (numCong > 0) {
        const metaTopBar = chart.getDatasetMeta(numCong - 1);
        if (metaTopBar && metaTopBar.data) {
          metaTopBar.data.forEach((bar, idx) => {
            const totBar = totalesApilados[idx] || 0;
            if (totBar > 0 && bar && !Number.isNaN(bar.x) && !Number.isNaN(bar.y)) {
              ctx.fillStyle = "#334155";
              ctx.textBaseline = "bottom";
              ctx.fillText(String(totBar), bar.x, bar.y - 4);
            }
          });
        }
      }

      if (metaCentral && metaCentral.data) {
        metaCentral.data.forEach((pt, idx) => {
          const valC = safeCentralDia[idx] || 0;
          if (pt && !Number.isNaN(pt.x) && !Number.isNaN(pt.y)) {
            ctx.fillStyle = colorLineaHex;
            ctx.textBaseline = "bottom";
            ctx.fillText(`Central: ${valC}`, pt.x, pt.y - 7);
          }
        });
      }

      ctx.restore();
    }
  };

  const datasets = [
    ...safeCongSeries.map((s, idx) => ({
      type: "bar",
      label: s.label,
      data: s.data,
      backgroundColor: s.color,
      borderWidth: 0,
      borderRadius: idx === safeCongSeries.length - 1 ? { topLeft: 5, topRight: 5 } : 0,
      maxBarThickness: 38,
      order: 2
    })),
    {
      type: "line",
      label: tituloSerieLinea,
      data: safeCentralDia,
      borderColor: colorLineaHex,
      backgroundColor: areaLineaRgba,
      fill: false,
      tension: 0.25,
      borderWidth: 2.5,
      pointRadius: 4,
      pointHoverRadius: 6,
      pointBackgroundColor: colorLineaHex,
      pointBorderColor: "#ffffff",
      pointBorderWidth: 1.5,
      order: 0
    }
  ];

  return new Chart(canvasEl, {
    type: "bar",
    data: {
      labels: safeLabels,
      datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: 18, right: 12, left: 4, bottom: 2 }
      },
      scales: {
        x: {
          stacked: true,
          grid: { display: false },
          border: { display: false },
          ticks: { font: { size: fontTick, weight: "600" }, color: "#475569" }
        },
        y: {
          stacked: true,
          beginAtZero: true,
          suggestedMax,
          border: { display: false },
          grid: { color: "rgba(148, 163, 184, 0.14)" },
          ticks: { stepSize: stepSizeY, precision: 0, font: { size: fontTick, weight: "600" }, color: "#64748b" }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: {
            usePointStyle: true,
            boxWidth: 10,
            boxHeight: 10,
            padding: 12,
            font: { size: fontLegend, weight: "600" },
            color: "#334155"
          }
        },
        tooltip: {
          backgroundColor: "#0f172a",
          padding: 10,
          titleFont: { size: fontTick + 1 },
          bodyFont: { size: fontTick },
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}`
          }
        }
      }
    },
    plugins: [etiquetasEjecutivasPlugin]
  });
}

function crearGraficoTratadosBarrasYEvangLinea(canvasId, instanceRef, labelsArr, serieTrArr, serieEvArr, esPopup = false) {
  if (instanceRef) instanceRef.destroy();
  const canvasEl = document.getElementById(canvasId);
  if (!canvasEl) return null;

  const safeTr = Array.isArray(serieTrArr) ? serieTrArr.map(v => Number(v) || 0) : [];
  const safeEv = Array.isArray(serieEvArr) ? serieEvArr.map(v => Number(v) || 0) : [];
  const maxTr = calcularTechoEjeY(safeTr, esPopup);

  const esEscritorio = !window.matchMedia || window.matchMedia("(min-width: 768px)").matches;
  const fontEtiqueta = esEscritorio ? (esPopup ? "bold 12px sans-serif" : "bold 11px sans-serif") : "bold 10px sans-serif";
  const fontTick = esEscritorio ? (esPopup ? 12 : 11) : 10;
  const fontLegend = esEscritorio ? (esPopup ? 12 : 11) : 10;

  const etiquetasMixtasPlugin = {
    id: "etiquetasTratadosYEvang_" + canvasId,
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const metaTr = chart.getDatasetMeta(0);
      const metaEv = chart.getDatasetMeta(1);

      ctx.save();
      ctx.font = fontEtiqueta;
      ctx.textAlign = "center";

      if (metaTr && metaTr.data) {
        metaTr.data.forEach((bar, idx) => {
          const val = safeTr[idx] || 0;
          if (bar && !Number.isNaN(bar.x) && !Number.isNaN(bar.y)) {
            ctx.fillStyle = "#c2410c";
            ctx.textBaseline = "bottom";
            ctx.fillText(String(val), bar.x, bar.y - 4);
          }
        });
      }

      if (metaEv && metaEv.data) {
        metaEv.data.forEach((pt, idx) => {
          const val = safeEv[idx] || 0;
          if (pt && !Number.isNaN(pt.x) && !Number.isNaN(pt.y)) {
            ctx.fillStyle = "#1d4ed8";
            ctx.textBaseline = "bottom";
            ctx.fillText(String(val), pt.x, pt.y - 7);
          }
        });
      }

      ctx.restore();
    }
  };

  return new Chart(canvasEl, {
    type: "bar",
    data: {
      labels: labelsArr || [],
      datasets: [
        {
          type: "bar",
          label: "Tratados",
          data: safeTr,
          backgroundColor: "#f97316",
          borderRadius: 5,
          order: 2
        },
        {
          type: "line",
          label: "Evangelizados",
          data: safeEv,
          borderColor: "#2563eb",
          backgroundColor: "rgba(37, 99, 235, 0.14)",
          fill: false,
          tension: 0.25,
          borderWidth: 2.5,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointBackgroundColor: "#2563eb",
          pointBorderColor: "#ffffff",
          pointBorderWidth: 1.5,
          order: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: { top: 20, right: 12, left: 4 }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { size: fontTick, weight: "600" }, color: "#475569" }
        },
        y: {
          beginAtZero: true,
          suggestedMax: maxTr,
          grid: { color: "rgba(148, 163, 184, 0.16)" },
          ticks: { precision: 0, font: { size: fontTick, weight: "600" }, color: "#475569" }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: "bottom",
          labels: {
            usePointStyle: true,
            boxWidth: 10,
            boxHeight: 10,
            padding: 10,
            font: { size: fontLegend, weight: "600" }
          }
        },
        tooltip: {
          backgroundColor: "#0f172a",
          padding: 10,
          titleFont: { size: fontTick + 1 },
          bodyFont: { size: fontTick },
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y}`
          }
        }
      }
    },
    plugins: [etiquetasMixtasPlugin]
  });
}

function obtenerDatosCongregacionesVsCentral() {
  const mes = document.getElementById("filtro-mes")?.value || "TODOS";
  const groupKey = mes === "TODOS" ? "MES" : "FECHA";

  const registrosMes = (DB.evangelismo || []).filter(r => {
    const m = mesClave(r.Anio_Mes, r.Fecha);
    if (mes !== "TODOS" && m !== mes) return false;
    return true;
  });

  const claves = [...new Set(
    registrosMes
      .map(r => groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha))
      .filter(Boolean)
  )].sort();

  const labels = claves.map(c => groupKey === "FECHA" ? fechaDMA(c) : c);

  const congMap = [
    { key: "NA", obra: "Nuevo Amanecer" },
    { key: "LH", obra: "Los Heraldos" },
    { key: "SJL", obra: "SJL" },
    { key: "Belaunde", obra: "Belaunde" }
  ];

  const evCong = { NA: [], LH: [], SJL: [], Belaunde: [] };
  const trCong = { NA: [], LH: [], SJL: [], Belaunde: [] };
  const evCentralDia = [];
  const trCentralDia = [];

  claves.forEach(c => {
    const regsClave = registrosMes.filter(r =>
      (groupKey === "MES" ? mesClave(r.Anio_Mes, r.Fecha) : claveFecha(r.Fecha)) === c
    );

    congMap.forEach(item => {
      const evVal = regsClave
        .filter(r => normalizarObraTexto(r.Obra) === item.obra)
        .reduce((sum, r) => sum + (Number(r.Evangelizados) || 0), 0);
      const trVal = regsClave
        .filter(r => normalizarObraTexto(r.Obra) === item.obra)
        .reduce((sum, r) => sum + (Number(r.Tratados_Entregados) || 0), 0);

      evCong[item.key].push(evVal);
      trCong[item.key].push(trVal);
    });

    const evLO = regsClave
      .filter(r => normalizarObraTexto(r.Obra) === "Los Olivos")
      .reduce((sum, r) => sum + (Number(r.Evangelizados) || 0), 0);
    const trLO = regsClave
      .filter(r => normalizarObraTexto(r.Obra) === "Los Olivos")
      .reduce((sum, r) => sum + (Number(r.Tratados_Entregados) || 0), 0);

    evCentralDia.push(evLO);
    trCentralDia.push(trLO);
  });

  const subtituloTxt = mes === "TODOS"
    ? "Congregaciones (NA, LH, SJL, Belaunde) en barras apiladas vs. Central (del periodo) • Todo el Año"
    : `Congregaciones (NA, LH, SJL, Belaunde) en barras apiladas vs. Central (del día) • Mes ${mes}`;

  return {
    labels,
    evCong,
    trCong,
    evCentralDia,
    trCentralDia,
    subtituloTxt
  };
}

function renderizarGraficosCongregacionesVsCentral() {
  const {
    labels,
    evCong,
    trCong,
    evCentralDia,
    trCentralDia,
    subtituloTxt
  } = obtenerDatosCongregacionesVsCentral();

  sincronizarEstadoGraficosWeb({
    congregaciones: {
      labels: [...labels],
      evCong: {
        NA: [...evCong.NA],
        LH: [...evCong.LH],
        SJL: [...evCong.SJL],
        Belaunde: [...evCong.Belaunde]
      },
      trCong: {
        NA: [...trCong.NA],
        LH: [...trCong.LH],
        SJL: [...trCong.SJL],
        Belaunde: [...trCong.Belaunde]
      },
      evCentralDia: [...evCentralDia],
      trCentralDia: [...trCentralDia],
      subtituloTxt
    }
  });

  const subEv = document.getElementById("subtitulo-evang-mes-cong");
  const subTr = document.getElementById("subtitulo-tratados-mes-cong");
  if (subEv) subEv.textContent = subtituloTxt;
  if (subTr) subTr.textContent = subtituloTxt;

  chartEvangMesCong = crearGraficoCongregacionesVsCentral(
    "chart-evang-mes-cong",
    chartEvangMesCong,
    "Central (del día)",
    labels,
    evCong,
    evCentralDia,
    "#2563eb",
    "rgba(37, 99, 235, 0.14)",
    false
  );

  chartTratadosMesCong = crearGraficoCongregacionesVsCentral(
    "chart-tratados-mes-cong",
    chartTratadosMesCong,
    "Central (del día)",
    labels,
    trCong,
    trCentralDia,
    "#ea580c",
    "rgba(234, 88, 12, 0.14)",
    false
  );
}

/* =========================================================
   11. VENTANA EMERGENTE (POPUP) AL PULSAR EL ÍCONO DEL OJO
   ========================================================= */
let popupChartsInstances = [];

function destruirPopupCharts() {
  popupChartsInstances.forEach(ch => {
    try { if (ch) ch.destroy(); } catch (e) {}
  });
  popupChartsInstances = [];
}

function cerrarPopupGrafico() {
  const backdrop = document.getElementById("grafico-popup-backdrop");
  if (backdrop) backdrop.classList.remove("is-open");
  destruirPopupCharts();
  const body = document.getElementById("grafico-popup-body");
  if (body) body.innerHTML = "";
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    const backdrop = document.getElementById("grafico-popup-backdrop");
    if (backdrop && backdrop.classList.contains("is-open")) {
      cerrarPopupGrafico();
    }
  }
});

function abrirPopupGrafico(tipo) {
  const backdrop = document.getElementById("grafico-popup-backdrop");
  const tituloEl = document.getElementById("grafico-popup-titulo");
  const subtituloEl = document.getElementById("grafico-popup-subtitulo");
  const body = document.getElementById("grafico-popup-body");
  if (!backdrop || !body) return;

  destruirPopupCharts();

  const estado = ultimoEstadoGraficosWeb || {};
  const labels = Array.isArray(estado.labels) ? estado.labels : [];
  const seriePres = Array.isArray(estado.seriePres) ? estado.seriePres : [];
  const serieVan = Array.isArray(estado.serieVan) ? estado.serieVan : [];
  const serieCong = Array.isArray(estado.serieCong) ? estado.serieCong : [];
  const serieTieneVan = Array.isArray(estado.serieTieneVan) ? estado.serieTieneVan : [];
  const serieJust = Array.isArray(estado.serieJust) ? estado.serieJust : [];
  const serieInj = Array.isArray(estado.serieInj) ? estado.serieInj : [];
  const serieEv = Array.isArray(estado.serieEv) ? estado.serieEv : [];
  const serieTr = Array.isArray(estado.serieTr) ? estado.serieTr : [];
  const seriePctEfectiva = Array.isArray(estado.seriePctEfectiva) ? estado.seriePctEfectiva : [];

  if (subtituloEl && estado.contextoTxt) {
    subtituloEl.textContent = estado.contextoTxt;
  }

  if (tipo === "lineas_3") {
    if (tituloEl) tituloEl.textContent = "Estadística de Líneas (Hermanos Presentes, Evangelizados y Tratados)";
    const estH = document.getElementById("linea-estado-hermanos")?.textContent || "—";
    const estE = document.getElementById("linea-estado-evang")?.textContent || "—";
    const estT = document.getElementById("linea-estado-tratados")?.textContent || "—";

    body.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1 min-h-[24rem]">
        <div class="p-3.5 rounded-xl border border-emerald-200 bg-white flex flex-col">
          <p class="text-sm font-extrabold text-emerald-800">Hermanos Presentes</p>
          <p class="text-xs font-semibold text-slate-600 mb-2">${estH}</p>
          <div class="flex-1 min-h-[18rem]"><canvas id="popup-canvas-hermanos"></canvas></div>
        </div>
        <div class="p-3.5 rounded-xl border border-blue-200 bg-white flex flex-col">
          <p class="text-sm font-extrabold text-blue-800">Evangelizados</p>
          <p class="text-xs font-semibold text-slate-600 mb-2">${estE}</p>
          <div class="flex-1 min-h-[18rem]"><canvas id="popup-canvas-evang"></canvas></div>
        </div>
        <div class="p-3.5 rounded-xl border border-orange-200 bg-white flex flex-col">
          <p class="text-sm font-extrabold text-orange-800">Tratados Entregados</p>
          <p class="text-xs font-semibold text-slate-600 mb-2">${estT}</p>
          <div class="flex-1 min-h-[18rem]"><canvas id="popup-canvas-tratados"></canvas></div>
        </div>
      </div>
    `;

    backdrop.classList.add("is-open");

    popupChartsInstances.push(
      crearGraficoHermanosConApoyo("popup-canvas-hermanos", null, seriePres, serieVan, serieCong, labels, false),
      crearGraficoLineaConApoyo("popup-canvas-evang", null, "Evangelizados", serieEv, "#2563eb", labels, serieTieneVan, false),
      crearGraficoLineaConApoyo("popup-canvas-tratados", null, "Tratados", serieTr, "#f97316", labels, serieTieneVan, false)
    );
    return;
  }

  if (tipo === "asistencia") {
    if (tituloEl) tituloEl.textContent = "Evolución de Asistencia";
    body.innerHTML = `<div class="bg-white p-4 rounded-xl border border-slate-200 flex-1 min-h-[24rem]"><canvas id="popup-canvas-single"></canvas></div>`;
    backdrop.classList.add("is-open");

    const ch = new Chart(document.getElementById("popup-canvas-single"), {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            type: "line",
            label: "% Efectiva",
            data: seriePctEfectiva,
            borderColor: "#0f172a",
            backgroundColor: "#0f172a",
            borderWidth: 2,
            pointRadius: 3.5,
            pointHoverRadius: 5,
            tension: 0.2,
            yAxisID: "y1",
            order: 0
          },
          { type: "bar", label: "Presentes", data: seriePres, backgroundColor: "#16a34a", borderRadius: 4, yAxisID: "y", order: 1 },
          { type: "bar", label: "Justif.", data: serieJust, backgroundColor: "#f59e0b", borderRadius: 4, yAxisID: "y", order: 2 },
          { type: "bar", label: "Injust.", data: serieInj, backgroundColor: "#dc2626", borderRadius: 4, yAxisID: "y", order: 3 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { font: { size: 10, weight: "600" }, color: "#475569" } },
          y: { stacked: true, beginAtZero: true, position: "left", grid: { color: "rgba(148, 163, 184, 0.16)" }, ticks: { precision: 0, font: { size: 10 }, color: "#475569" } },
          y1: { beginAtZero: true, min: 0, max: 100, position: "right", grid: { drawOnChartArea: false }, ticks: { font: { size: 10, weight: "600" }, color: "#0f172a", callback: v => `${v}%` } }
        },
        plugins: {
          legend: { display: true, position: "bottom", labels: { boxWidth: 10, boxHeight: 10, padding: 10, font: { size: 10, weight: "600" } } },
          tooltip: {
            backgroundColor: "#0f172a",
            padding: 10,
            callbacks: {
              label: (ctx) => ctx.dataset.yAxisID === "y1"
                ? `${ctx.dataset.label}: ${ctx.parsed.y}%`
                : `${ctx.dataset.label}: ${ctx.parsed.y}`
            }
          }
        }
      }
    });
    popupChartsInstances.push(ch);
    return;
  }

  if (tipo === "evangelismo") {
    if (tituloEl) tituloEl.textContent = "Evangelizados y Tratados";
    body.innerHTML = `<div class="bg-white p-4 rounded-xl border border-slate-200 flex-1 min-h-[24rem]"><canvas id="popup-canvas-single"></canvas></div>`;
    backdrop.classList.add("is-open");

    const ch = crearGraficoTratadosBarrasYEvangLinea("popup-canvas-single", null, labels, serieTr, serieEv, false);
    popupChartsInstances.push(ch);
    return;
  }

  if (tipo === "bullet") {
    if (tituloEl) tituloEl.textContent = "Asistencia Efectiva (Bullet)";
    body.innerHTML = `<div class="bg-white p-4 rounded-xl border border-slate-200 flex-1 min-h-[22rem]"><canvas id="popup-canvas-single"></canvas></div>`;
    backdrop.classList.add("is-open");

    const ch = crearBulletAsistenciaEfectiva(
      "popup-canvas-single",
      null,
      estado.presBullet,
      estado.habBullet,
      estado.pctBullet,
      estado.detalleBullet
    );
    popupChartsInstances.push(ch);
    return;
  }

  if (tipo === "evang_mes_cong" || tipo === "tratados_mes_cong") {
    const congData = estado.congregaciones;
    if (!congData) return;

    const esEv = tipo === "evang_mes_cong";
    if (tituloEl) {
      tituloEl.textContent = esEv
        ? "Evangelizados en el mes (Congregaciones vs. Central)"
        : "Tratados entregados en el mes (Congregaciones vs. Central)";
    }
    if (subtituloEl && congData.subtituloTxt) {
      subtituloEl.textContent = congData.subtituloTxt;
    }

    body.innerHTML = `<div class="bg-white p-4 rounded-xl border border-slate-200 flex-1 min-h-[24rem]"><canvas id="popup-canvas-single"></canvas></div>`;
    backdrop.classList.add("is-open");

    const ch = crearGraficoCongregacionesVsCentral(
      "popup-canvas-single",
      null,
      "Central (del día)",
      congData.labels,
      esEv ? congData.evCong : congData.trCong,
      esEv ? congData.evCentralDia : congData.trCentralDia,
      esEv ? "#2563eb" : "#ea580c",
      esEv ? "rgba(37, 99, 235, 0.14)" : "rgba(234, 88, 12, 0.14)",
      false
    );
    popupChartsInstances.push(ch);
  }
}

/* =========================================================
   12. SINCRONIZACIÓN DE BARRA INFERIOR (SOLO CELULAR < 768px)
   ========================================================= */
function sincronizarBarraMovil() {
  const loginOculto = !document.getElementById("login-screen")?.classList.contains("hidden");
  const enPresentacion = document.body.classList.contains("presentation-mode");
  const mobileDock = document.getElementById("mobile-bottom-dock");

  const mostrar = !loginOculto && !enPresentacion;
  document.body.classList.toggle("has-mobile-bottom-bar", mostrar);

  if (mobileDock) {
    mobileDock.classList.toggle("hidden", !mostrar);
    mobileDock.classList.toggle("flex", mostrar);
  }

  const countClases = document.getElementById("badge-count-clases")?.textContent ?? "0";
  const countMultas = document.getElementById("badge-count-multas")?.textContent ?? "0";
  const mBadgeClases = document.getElementById("mobile-badge-count-clases");
  const mBadgeMultas = document.getElementById("mobile-badge-count-multas");

  if (mBadgeClases) mBadgeClases.textContent = countClases;
  if (mBadgeMultas) mBadgeMultas.textContent = countMultas;
}

if (typeof procesarDatosRecibidos === "function") {
  const _procesarDatosOriginal = procesarDatosRecibidos;
  procesarDatosRecibidos = function(data, errEl) {
    _procesarDatosOriginal(data, errEl);
    sincronizarBarraMovil();
  };
}

if (typeof renderWidgetClases === "function") {
  const _renderWidgetClasesOriginal = renderWidgetClases;
  renderWidgetClases = function() {
    _renderWidgetClasesOriginal();
    sincronizarBarraMovil();
  };
}

if (typeof renderWidgetMultas === "function") {
  const _renderWidgetMultasOriginal = renderWidgetMultas;
  renderWidgetMultas = function() {
    _renderWidgetMultasOriginal();
    sincronizarBarraMovil();
  };
}

if (typeof aplicarEstadoBloqueoMesFormulario === "function") {
  const _aplicarBloqueoMesOriginal = aplicarEstadoBloqueoMesFormulario;
  aplicarEstadoBloqueoMesFormulario = function(bloqueadoMes, fecha) {
    _aplicarBloqueoMesOriginal(bloqueadoMes, fecha);
    sincronizarBarraMovil();
  };
}

if (typeof togglePresentacion === "function") {
  const _togglePresentacionOriginal = togglePresentacion;
  togglePresentacion = function() {
    _togglePresentacionOriginal();
    sincronizarBarraMovil();
  };
}

/* =========================================================
   SUBPESTAÑAS TRATADOS / ASISTENCIA + CONTROLES FIJOS
   ========================================================= */
let subpestanaAsistenciaActiva = "asistencia";
let filtroNombreAsistencia = "";

function normalizarBusquedaTexto(txt) {
  return String(txt || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function cambiarSubpestanaAsistencia(tab) {
  subpestanaAsistenciaActiva = tab === "tratados" ? "tratados" : "asistencia";

  const panelTratados = document.getElementById("subview-asis-tratados");
  const panelLista = document.getElementById("subview-asis-lista");
  const btnTratados = document.getElementById("subtab-asis-tratados");
  const btnLista = document.getElementById("subtab-asis-lista");

  const esTratados = subpestanaAsistenciaActiva === "tratados";

  if (panelTratados) panelTratados.classList.toggle("hidden", !esTratados);
  if (panelLista) panelLista.classList.toggle("hidden", esTratados);

  if (btnTratados) {
    btnTratados.className = esTratados
      ? "px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm transition"
      : "px-3.5 py-1.5 rounded-lg text-xs font-bold border border-emerald-700 bg-white text-emerald-800 hover:bg-emerald-50 shadow-sm transition";
  }

  if (btnLista) {
    btnLista.className = !esTratados
      ? "px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm transition"
      : "px-3.5 py-1.5 rounded-lg text-xs font-bold border border-emerald-700 bg-white text-emerald-800 hover:bg-emerald-50 shadow-sm transition";
  }
sincronizarControlesAsistencia();
}

function sincronizarFiltroObraDesdeTratados(nuevaObra) {
  const obraAsis = document.getElementById("asis-filtro-obra");
  if (obraAsis && obraAsis.value !== nuevaObra) {
    obraAsis.value = nuevaObra;
  }
  if (typeof renderListaAsistencia === "function") {
    renderListaAsistencia();
  }
}

function cambiarObraDesdeAsistencia(nuevaObra) {
  const obraTratados = document.getElementById("reg-obra");
  if (obraTratados && obraTratados.value !== nuevaObra) {
    obraTratados.value = nuevaObra;
  }
  if (typeof renderListaAsistencia === "function") {
    renderListaAsistencia();
  }
}

function abrirSelectorFechaDesdeAsistencia() {
  if (typeof pickerViernes !== "undefined" && pickerViernes && typeof pickerViernes.open === "function") {
    pickerViernes.open();
    return;
  }
  const fechaInp = document.getElementById("reg-fecha");
  if (fechaInp) fechaInp.focus();
}

function setFiltroNombreAsistencia(valor) {
  filtroNombreAsistencia = String(valor || "");
  if (typeof renderListaAsistencia === "function") {
    renderListaAsistencia();
  }
}

function sincronizarControlesAsistencia() {
  const obraTratados = document.getElementById("reg-obra");
  const obraAsis = document.getElementById("asis-filtro-obra");
  if (obraTratados && obraAsis && obraAsis.value !== obraTratados.value) {
    obraAsis.value = obraTratados.value;
  }

  const fechaInp = document.getElementById("reg-fecha");
  const fechaDisplay = document.getElementById("asis-fecha-display");
  if (fechaInp && fechaDisplay) {
    const fIso = typeof claveFecha === "function" ? claveFecha(fechaInp.value) : fechaInp.value;
    fechaDisplay.textContent = (fIso && typeof fechaSlashDMA === "function") ? fechaSlashDMA(fIso) : (fechaInp.value || "—");
  }

  const btnTop = document.getElementById("btn-guardar-asis");
  const btnIcono = document.getElementById("asis-btn-guardar-icono");
  if (btnTop && btnIcono) {
    btnIcono.disabled = Boolean(btnTop.disabled);
    btnIcono.classList.toggle("opacity-50", Boolean(btnTop.disabled));
    btnIcono.classList.toggle("cursor-not-allowed", Boolean(btnTop.disabled));
  }
}

if (typeof renderListaAsistencia === "function") {
  const _renderListaAsisBase = renderListaAsistencia;
  renderListaAsistencia = function() {
    _renderListaAsisBase();
    const q = normalizarBusquedaTexto(filtroNombreAsistencia);
    const container = document.getElementById("lista-asistencia-body");
    if (container) {
      Array.from(container.children).forEach(card => {
        if (!q) {
          card.style.display = "";
        } else {
          const txt = normalizarBusquedaTexto(card.textContent);
          card.style.display = txt.includes(q) ? "" : "none";
        }
      });
    }
    sincronizarControlesAsistencia();
  };
}

if (typeof cargarFormularioFecha === "function") {
  const _cargarFormFechaBase = cargarFormularioFecha;
  cargarFormularioFecha = function() {
    _cargarFormFechaBase();
    sincronizarControlesAsistencia();
  };
}

(function initModuloCollage() {
  window._fotosCollage = window._fotosCollage || [];
  const MIN_FOTOS = 6;
  const MAX_FOTOS = 15;
  const LOGO_SRC = "assets/logo-arca-misionera.png";

  const origCambiarTab = typeof window.cambiarTab === "function" ? window.cambiarTab : null;
  if (origCambiarTab) {
    window.cambiarTab = function (tabName, ...rest) {
      const secCollage = document.getElementById("view-collage");
      const btnCollage = document.getElementById("tab-collage");

      if (tabName === "collage") {
        document.querySelectorAll("main > section[id^='view-']").forEach(sec => {
          sec.classList.toggle("hidden", sec.id !== "view-collage");
        });
        document.querySelectorAll(".nav-pill-btn").forEach(btn => {
          btn.classList.remove("nav-pill-active", "bg-emerald-800", "text-white", "border-emerald-800");
          btn.classList.add("bg-slate-50", "text-slate-700", "border-slate-200");
        });
        if (btnCollage) {
          btnCollage.textContent = "6. Collage";
          btnCollage.classList.remove("bg-slate-50", "text-slate-700", "border-slate-200");
          btnCollage.classList.add("nav-pill-active", "bg-emerald-800", "text-white", "border-emerald-800");
        }
        renderCollage();
        return;
      }

      if (secCollage) secCollage.classList.add("hidden");
      if (btnCollage) {
        btnCollage.textContent = "6. Collage";
        btnCollage.classList.remove("nav-pill-active", "bg-emerald-800", "text-white", "border-emerald-800");
        btnCollage.classList.add("bg-slate-50", "text-slate-700", "border-slate-200");
      }
      return origCambiarTab.call(this, tabName, ...rest);
    };
  }

  // Retorna { boxes: [[x, y, w, h], ...], badgePos: [cx, cy] } en coordenadas normalizadas 0..1
  function obtenerPlantilla(n) {
    if (n === 9) {
      const filas = n / 3;
      const cols = 3;
      const padX = 0.04, padY = 0.035;
      const gapX = 0.022, gapY = 0.022;
      const w = (1 - padX * 2 - gapX * (cols - 1)) / cols;
      const h = (1 - padY * 2 - gapY * (filas - 1)) / filas;
      const boxes = [];
      for (let r = 0; r < filas; r++) {
        for (let c = 0; c < cols; c++) {
          boxes.push([
            padX + c * (w + gapX),
            padY + r * (h + gapY),
            w,
            h
          ]);
        }
      }
      return { boxes, badgePos: [0.5, 0.5] };
    }

    switch (n) {
      case 6:
        return {
          boxes: [
            [0.04, 0.05, 0.29, 0.36], [0.355, 0.05, 0.29, 0.36], [0.67, 0.05, 0.29, 0.36],
            [0.04, 0.59, 0.29, 0.36], [0.355, 0.59, 0.29, 0.36], [0.67, 0.59, 0.29, 0.36]
          ],
          badgePos: [0.5, 0.5]
        };

      case 7:
        // Logo + texto arriba; 7 fotos debajo acomodadas sin que el emblema tape ninguna
        return {
          boxes: [
            [0.04, 0.145, 0.29, 0.245], [0.355, 0.145, 0.29, 0.245], [0.67, 0.145, 0.29, 0.245],
            [0.24, 0.415, 0.52, 0.27],
            [0.04, 0.71, 0.29, 0.25], [0.355, 0.71, 0.29, 0.25], [0.67, 0.71, 0.29, 0.25]
          ],
          badgePos: [0.5, 0.072]
        };

      case 8:
        // Disposición de fotos tal como está
        return {
          boxes: [
            [0.04, 0.04, 0.29, 0.26], [0.355, 0.04, 0.29, 0.26], [0.67, 0.04, 0.29, 0.26],
            [0.04, 0.33, 0.27, 0.33], [0.69, 0.33, 0.27, 0.33],
            [0.04, 0.69, 0.29, 0.27], [0.355, 0.69, 0.29, 0.27], [0.67, 0.69, 0.29, 0.27]
          ],
          badgePos: [0.5, 0.5]
        };

      case 10:
        // Disposición de fotos tal como está
        return {
          boxes: [
            [0.04, 0.035, 0.29, 0.21], [0.355, 0.035, 0.29, 0.21], [0.67, 0.035, 0.29, 0.21],
            [0.04, 0.27, 0.445, 0.22], [0.515, 0.27, 0.445, 0.22],
            [0.04, 0.515, 0.445, 0.22], [0.515, 0.515, 0.445, 0.22],
            [0.04, 0.76, 0.29, 0.205], [0.355, 0.76, 0.29, 0.205], [0.67, 0.76, 0.29, 0.205]
          ],
          badgePos: [0.5, 0.505]
        };

      case 11:
        // 10 alrededor + 1 al centro, con logo + letra arriba en el centro
        return {
          boxes: [
            // Arriba (3)
            [0.04, 0.03, 0.29, 0.175], [0.355, 0.03, 0.29, 0.175], [0.67, 0.03, 0.29, 0.175],
            // Izquierda (2) y Derecha (2)
            [0.04, 0.225, 0.225, 0.25], [0.04, 0.495, 0.225, 0.25],
            [0.735, 0.225, 0.225, 0.25], [0.735, 0.495, 0.225, 0.25],
            // Abajo (3)
            [0.04, 0.77, 0.29, 0.195], [0.355, 0.77, 0.29, 0.195], [0.67, 0.77, 0.29, 0.195],
            // Centro (1) debajo del emblema superior
            [0.285, 0.355, 0.43, 0.39]
          ],
          badgePos: [0.5, 0.28]
        };

      case 12:
        // 11 alrededor + 1 al centro, con logo + letra arriba en el centro
        return {
          boxes: [
            // Arriba (3)
            [0.04, 0.03, 0.29, 0.17], [0.355, 0.03, 0.29, 0.17], [0.67, 0.03, 0.29, 0.17],
            // Izquierda (2) y Derecha (2)
            [0.04, 0.22, 0.225, 0.26], [0.04, 0.50, 0.225, 0.26],
            [0.735, 0.22, 0.225, 0.26], [0.735, 0.50, 0.225, 0.26],
            // Abajo (4) -> 3 + 2 + 2 + 4 = 11 alrededor
            [0.035, 0.78, 0.225, 0.19], [0.272, 0.78, 0.225, 0.19], [0.51, 0.78, 0.225, 0.19], [0.747, 0.78, 0.218, 0.19],
            // Centro (1) debajo del emblema superior -> + 1 = 12 fotos
            [0.285, 0.35, 0.43, 0.41]
          ],
          badgePos: [0.5, 0.275]
        };    
      case 13:
        // 12 alrededor + 1 al centro, con logo + letra arriba en el centro
        return {
          boxes: [
            // Arriba (4)
            [0.035, 0.025, 0.225, 0.16], [0.272, 0.025, 0.225, 0.16], [0.51, 0.025, 0.225, 0.16], [0.747, 0.025, 0.218, 0.16],
            // Izquierda (2) y Derecha (2)
            [0.035, 0.205, 0.225, 0.27], [0.035, 0.495, 0.225, 0.27],
            [0.74, 0.205, 0.225, 0.27], [0.74, 0.495, 0.225, 0.27],
            // Abajo (4)
            [0.035, 0.785, 0.225, 0.185], [0.272, 0.785, 0.225, 0.185], [0.51, 0.785, 0.225, 0.185], [0.747, 0.785, 0.218, 0.185],
            // Centro (1) debajo del emblema superior
            [0.285, 0.34, 0.43, 0.42]
          ],
          badgePos: [0.5, 0.26]
        };

      case 14:
        // 13 alrededor + 1 al centro, con logo + letra arriba en el centro
        return {
          boxes: [
            // Arriba (4)
            [0.035, 0.025, 0.225, 0.155], [0.272, 0.025, 0.225, 0.155], [0.51, 0.025, 0.225, 0.155], [0.747, 0.025, 0.218, 0.155],
            // Izquierda (3)
            [0.035, 0.195, 0.22, 0.18], [0.035, 0.39, 0.22, 0.18], [0.035, 0.585, 0.22, 0.18],
            // Derecha (3)
            [0.745, 0.195, 0.22, 0.18], [0.745, 0.39, 0.22, 0.18], [0.745, 0.585, 0.22, 0.18],
            // Abajo (3)
            [0.035, 0.785, 0.295, 0.185], [0.352, 0.785, 0.295, 0.185], [0.67, 0.785, 0.295, 0.185],
            // Centro (1) debajo del emblema superior
            [0.28, 0.34, 0.44, 0.42]
          ],
          badgePos: [0.5, 0.26]
        };

      case 15:
        // 14 alrededor + 1 al centro, con logo + letra arriba en el centro
        return {
          boxes: [
            // Arriba (4)
            [0.035, 0.025, 0.225, 0.155], [0.272, 0.025, 0.225, 0.155], [0.51, 0.025, 0.225, 0.155], [0.747, 0.025, 0.218, 0.155],
            // Izquierda (3)
            [0.035, 0.195, 0.22, 0.18], [0.035, 0.39, 0.22, 0.18], [0.035, 0.585, 0.22, 0.18],
            // Derecha (3)
            [0.745, 0.195, 0.22, 0.18], [0.745, 0.39, 0.22, 0.18], [0.745, 0.585, 0.22, 0.18],
            // Abajo (4)
            [0.035, 0.785, 0.225, 0.185], [0.272, 0.785, 0.225, 0.185], [0.51, 0.785, 0.225, 0.185], [0.747, 0.785, 0.218, 0.185],
            // Centro (1) debajo del emblema superior
            [0.28, 0.34, 0.44, 0.42]
          ],
          badgePos: [0.5, 0.26]
        };
    }
    return null;
  }

  window.agregarFotosCollage = function (fileList) {
    if (!fileList || !fileList.length) return;
    let omitidas = 0;

    Array.from(fileList).forEach(file => {
      if (!file.type || !file.type.startsWith("image/")) return;
      if (window._fotosCollage.length >= MAX_FOTOS) {
        omitidas++;
        return;
      }
      const url = URL.createObjectURL(file);
      window._fotosCollage.push({ url, name: file.name || "foto" });
    });

    const input = document.getElementById("collage-input-fotos");
    if (input) input.value = "";

    if (omitidas > 0) {
      alert(`El máximo por collage es ${MAX_FOTOS} fotos. Se omitieron ${omitidas}.`);
    }
    renderCollage();
  };

  window.quitarFotoCollage = function (idx) {
    const item = window._fotosCollage[idx];
    if (item && item.url && item.url.startsWith("blob:")) {
      URL.revokeObjectURL(item.url);
    }
    window._fotosCollage.splice(idx, 1);
    renderCollage();
  };

  window.limpiarCollage = function () {
    window._fotosCollage.forEach(item => {
      if (item && item.url && item.url.startsWith("blob:")) {
        URL.revokeObjectURL(item.url);
      }
    });
    window._fotosCollage = [];
    renderCollage();
  };

  window.renderCollage = function () {
    const boxesEl = document.getElementById("collage-boxes");
    const contadorEl = document.getElementById("collage-contador");
    const estadoEl = document.getElementById("collage-estado");
    const emblemaEl = document.getElementById("collage-emblema");
    if (!boxesEl) return;

    const fotos = window._fotosCollage || [];
    const n = fotos.length;

    if (contadorEl) {
      contadorEl.textContent = `${n} / ${MAX_FOTOS} fotos`;
    }

    if (n < MIN_FOTOS) {
      if (emblemaEl) emblemaEl.classList.add("hidden");
      if (estadoEl) {
        const faltan = MIN_FOTOS - n;
        estadoEl.className = "font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg";
        estadoEl.textContent = n === 0
          ? `Selecciona entre ${MIN_FOTOS} y ${MAX_FOTOS} fotos para generar el collage.`
          : `Faltan ${faltan} ${faltan === 1 ? "foto" : "fotos"} para alcanzar el mínimo de ${MIN_FOTOS}.`;
      }
      boxesEl.innerHTML = `
        <div class="w-full h-full flex items-center justify-center p-6 text-center text-xs sm:text-sm text-amber-950/75 font-medium">
          ${n === 0 ? "Toca <b>+ Elegir fotos</b> (mínimo 6, máximo 15)." : `Tienes ${n} de ${MIN_FOTOS} fotos mínimas. Agrega más para armar el collage.`}
        </div>
      `;
      return;
    }

    const plantilla = obtenerPlantilla(n);
    if (!plantilla) return;

    if (estadoEl) {
      estadoEl.className = "font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg";
      estadoEl.textContent = `Diseño automático aplicado para ${n} fotos.`;
    }

    if (emblemaEl) {
      emblemaEl.classList.remove("hidden");
      emblemaEl.style.left = `${(plantilla.badgePos[0] * 100).toFixed(1)}%`;
      emblemaEl.style.top = `${(plantilla.badgePos[1] * 100).toFixed(1)}%`;
    }

    boxesEl.innerHTML = plantilla.boxes.map(([x, y, w, h], idx) => {
      const f = fotos[idx];
      return `
        <div
          class="absolute bg-white p-1 sm:p-1.5 rounded-md shadow-md overflow-hidden"
          style="left:${(x * 100).toFixed(2)}%; top:${(y * 100).toFixed(2)}%; width:${(w * 100).toFixed(2)}%; height:${(h * 100).toFixed(2)}%;">
          <img src="${f.url}" alt="Foto ${idx + 1}" class="w-full h-full object-cover rounded-[3px]" />
          <button
            type="button"
            onclick="quitarFotoCollage(${idx})"
            title="Quitar foto"
            class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 hover:bg-red-600 text-white text-[11px] font-bold flex items-center justify-center transition">
            ✕
          </button>
        </div>
      `;
    }).join("");
  };

  function dibujarCover(ctx, img, dx, dy, dw, dh) {
    const imgRatio = img.width / img.height;
    const boxRatio = dw / dh;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (imgRatio > boxRatio) {
      sw = img.height * boxRatio;
      sx = (img.width - sw) / 2;
    } else {
      sh = img.width / boxRatio;
      sy = (img.height - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function dibujarContainCentrado(ctx, img, cx, cy, maxW, maxH) {
    const ratio = img.width / img.height;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
    return { w, h };
  }

  window.descargarCollagePNG = async function () {
    const fotos = window._fotosCollage || [];
    const n = fotos.length;

    if (n < MIN_FOTOS) {
      alert(`Necesitas al menos ${MIN_FOTOS} fotos para generar y guardar el collage (tienes ${n}).`);
      return;
    }
    if (n > MAX_FOTOS) {
      alert(`El máximo permitido es ${MAX_FOTOS} fotos.`);
      return;
    }

    const plantilla = obtenerPlantilla(n);
    if (!plantilla) return;

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }

    const cargarImg = (src) => new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

    try {
      const imgs = await Promise.all(fotos.map(f => cargarImg(f.url)));

      const W = 1200;
      const H = 1600;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");

      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#f7efe2");
      grad.addColorStop(0.55, "#ead7b7");
      grad.addColorStop(1, "#dfbe8d");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const marco = 8;
      imgs.forEach((img, idx) => {
        const [rx, ry, rw, rh] = plantilla.boxes[idx];
        const x = Math.round(rx * W);
        const y = Math.round(ry * H);
        const w = Math.round(rw * W);
        const h = Math.round(rh * H);

        ctx.save();
        ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y, w, h);
        ctx.restore();

        dibujarCover(ctx, img, x + marco, y + marco, Math.max(10, w - marco * 2), Math.max(10, h - marco * 2));
      });

      const cx = plantilla.badgePos[0] * W;
      const cy = plantilla.badgePos[1] * H;
      const texto = "Campaña Evangelizadora";
      const fontSize = n >= 11 ? 46 : 40;

      let logoImg = null;
      try {
        logoImg = await cargarImg(LOGO_SRC);
      } catch (_) {
        logoImg = null;
      }

      const maxLogoW = n >= 11 ? 265 : 225;
      const maxLogoH = n >= 11 ? 90 : 80;
      const totalBloqueH = maxLogoH + 10 + fontSize;
      const startY = cy - totalBloqueH / 2;

      if (logoImg) {
        ctx.save();
        ctx.shadowColor = "rgba(255, 255, 255, 0.9)";
        ctx.shadowBlur = 10;
        dibujarContainCentrado(ctx, logoImg, cx, startY + maxLogoH / 2, maxLogoW, maxLogoH);
        ctx.restore();
      } else {
        ctx.save();
        ctx.font = "italic 800 32px 'Playfair Display', Georgia, cursive";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 7;
        ctx.strokeStyle = "#ffffff";
        ctx.strokeText("Arca Misionera", cx, startY + maxLogoH / 2);
        ctx.fillStyle = "#15803d";
        ctx.fillText("Arca Misionera", cx, startY + maxLogoH / 2);
        ctx.restore();
      }

      const txtY = startY + maxLogoH + 10 + fontSize / 2;
      ctx.save();
      ctx.font = `italic 800 ${fontSize}px 'Playfair Display', Georgia, cursive`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(texto, cx, txtY);
      ctx.fillStyle = "#15803d";
      ctx.fillText(texto, cx, txtY);
      ctx.restore();

      const enlace = document.createElement("a");
      const fechaHoy = new Date().toISOString().slice(0, 10);
      enlace.download = `collage-campana-${n}fotos-${fechaHoy}.png`;
      enlace.href = canvas.toDataURL("image/png");
      enlace.click();
    } catch (e) {
      alert("No se pudo generar el PNG en este momento.");
    }
  };
})();

(function initMobileNavDrawer() {
  const MOBILE_BREAKPOINT = 768;

  function isMobileViewport() {
    return window.innerWidth < MOBILE_BREAKPOINT;
  }

  function setMobileNavOpen(open) {
    const shouldOpen = Boolean(open) && isMobileViewport();
    document.body.classList.toggle("mobile-nav-open", shouldOpen);
    const btn = document.getElementById("btn-mobile-menu");
    if (btn) {
      btn.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    }
  }

  window.toggleMobileNav = function (forceState) {
    if (!isMobileViewport()) {
      setMobileNavOpen(false);
      return;
    }
    const nextState = typeof forceState === "boolean"
      ? forceState
      : !document.body.classList.contains("mobile-nav-open");
    setMobileNavOpen(nextState);
  };

  function wrapCambiarTabForMobile() {
    if (typeof window.cambiarTab !== "function" || window.cambiarTab._mobileNavWrapped) {
      return;
    }
    const currentCambiarTab = window.cambiarTab;
    const wrapped = function (...args) {
      const result = currentCambiarTab.apply(this, args);
      if (isMobileViewport()) {
        setMobileNavOpen(false);
      }
      return result;
    };
    wrapped._mobileNavWrapped = true;
    window.cambiarTab = wrapped;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const backdrop = document.getElementById("mobile-nav-backdrop");
    if (backdrop) {
      backdrop.addEventListener("click", () => setMobileNavOpen(false));
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && document.body.classList.contains("mobile-nav-open")) {
        setMobileNavOpen(false);
      }
    });

    window.addEventListener("resize", () => {
      if (!isMobileViewport()) {
        setMobileNavOpen(false);
      }
    });

    wrapCambiarTabForMobile();
  });

  // Re-asegura el cierre en móvil incluso si initModuloCollage() envuelve window.cambiarTab después
  window.addEventListener("load", wrapCambiarTabForMobile);
})();
