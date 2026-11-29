"use strict";

const $ = (id) => document.getElementById(id);

// ==============================
// CONSTANTES Y ESTADO
// ==============================

const CLAVE_STORAGE = "torneoEquipos.v2";
const MIN_EQUIPOS = 2;
const MAX_EQUIPOS = 8;
const MAX_NOMBRE = 20;
const EQUIPOS_INICIALES = ["YAYO", "LEO", "SEBAS"];
const JORNADAS_INICIALES = 3;
const MSG_INICIAL = "Genera el torneo para comenzar.";

let EQUIPOS = [...EQUIPOS_INICIALES];
let partidos = [];
let siguienteId = 1;
let torneoGenerado = false;
let cantidadNormales = JORNADAS_INICIALES;

let campeon = null;
let golDeOroPendiente = false;
let golDeOroEquipos = [];
let golOroGanador = null;
let mensajeCampeonato = MSG_INICIAL;
let fasesEliminadas = 0;

// Estado solo de interfaz
let filtroEquipo = "todos";
let filtroEstado = "todos";
let editandoId = null;
const borradores = {};
let temporizadorToast = null;

// ==============================
// UTILIDADES
// ==============================

function mostrarMensaje(texto) {
    $("mensaje").textContent = texto;
}

function mostrarToast(texto) {
    const toast = $("toast");
    toast.textContent = texto;
    toast.classList.add("visible");

    clearTimeout(temporizadorToast);
    temporizadorToast = setTimeout(() => {
        toast.classList.remove("visible");
    }, 2800);
}

function escaparHTML(texto) {
    return String(texto).replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caracter]);
}

function formatoDG(valor) {
    return valor > 0 ? `+${valor}` : String(valor);
}

function leerEquipos() {
    const nombres = $("equipos").value
        .split(/\r?\n/)
        .map(nombre => nombre.trim().toUpperCase())
        .filter(Boolean);

    if (nombres.length < MIN_EQUIPOS || nombres.length > MAX_EQUIPOS) {
        return {
            error: `Debes ingresar entre ${MIN_EQUIPOS} y ${MAX_EQUIPOS} equipos (uno por línea).`
        };
    }

    if (new Set(nombres).size !== nombres.length) {
        return { error: "Los nombres de los equipos deben ser diferentes." };
    }

    if (nombres.some(nombre => nombre.length > MAX_NOMBRE)) {
        return { error: `Cada nombre debe tener máximo ${MAX_NOMBRE} caracteres.` };
    }

    return { nombres };
}

// ==============================
// GUARDADO AUTOMÁTICO (LOCALSTORAGE)
// ==============================

function guardarEstado() {
    try {
        localStorage.setItem(CLAVE_STORAGE, JSON.stringify({
            EQUIPOS,
            partidos,
            siguienteId,
            torneoGenerado,
            cantidadNormales,
            golOroGanador,
            filtroEquipo,
            filtroEstado
        }));
    } catch (error) {
        // Modo privado o almacenamiento lleno: la app sigue funcionando.
    }
}

function cargarEstado() {
    try {
        const crudo = localStorage.getItem(CLAVE_STORAGE);
        if (!crudo) return false;

        const datos = JSON.parse(crudo);

        if (
            !Array.isArray(datos.EQUIPOS) ||
            datos.EQUIPOS.length < MIN_EQUIPOS ||
            datos.EQUIPOS.length > MAX_EQUIPOS ||
            !Array.isArray(datos.partidos)
        ) {
            return false;
        }

        EQUIPOS = datos.EQUIPOS.map(String);

        partidos = datos.partidos.filter(p =>
            p &&
            EQUIPOS.includes(p.local) &&
            EQUIPOS.includes(p.visita) &&
            ["normal", "extra", "final"].includes(p.tipo)
        );

        const maxId = partidos.reduce((m, p) => Math.max(m, p.id || 0), 0);
        siguienteId = Number.isInteger(datos.siguienteId)
            ? Math.max(datos.siguienteId, maxId + 1)
            : maxId + 1;

        torneoGenerado = Boolean(datos.torneoGenerado) && partidos.length > 0;
        cantidadNormales = Number.isInteger(datos.cantidadNormales)
            ? datos.cantidadNormales
            : JORNADAS_INICIALES;
        golOroGanador = EQUIPOS.includes(datos.golOroGanador)
            ? datos.golOroGanador
            : null;

        filtroEquipo = datos.filtroEquipo || "todos";
        filtroEstado = ["todos", "pendientes", "jugados"].includes(datos.filtroEstado)
            ? datos.filtroEstado
            : "todos";

        return true;
    } catch (error) {
        return false;
    }
}

// ==============================
// EDITOR DE EQUIPOS (2 a 8)
// ==============================

function actualizarEquipos() {
    const lectura = leerEquipos();

    if (lectura.error) {
        mostrarMensaje(lectura.error);
        return;
    }

    if (torneoGenerado && !confirm(
        "Cambiar los equipos borrará los resultados actuales. ¿Deseas continuar?"
    )) {
        $("equipos").value = EQUIPOS.join("\n");
        return;
    }

    EQUIPOS = [...lectura.nombres];
    $("equipos").value = EQUIPOS.join("\n");

    reiniciarTorneo();
    filtroEquipo = "todos";
    mostrarTodo();

    mostrarMensaje("Equipos actualizados. Ahora pulsa Generar torneo.");
}

function reiniciarTorneo() {
    partidos = [];
    siguienteId = 1;
    torneoGenerado = false;
    campeon = null;
    golDeOroPendiente = false;
    golDeOroEquipos = [];
    golOroGanador = null;
    editandoId = null;
    mensajeCampeonato = MSG_INICIAL;

    Object.keys(borradores).forEach(clave => delete borradores[clave]);
    $("animacionCampeon")?.remove();
}

function reiniciarTodo() {
    if (!confirm(
        "¿Reiniciar TODO el torneo?\n\nSe borrarán los equipos, los partidos, los resultados y el progreso guardado."
    )) {
        return;
    }

    try {
        localStorage.removeItem(CLAVE_STORAGE);
    } catch (error) {
        // Se ignora: el estado en memoria se reinicia igualmente.
    }

    EQUIPOS = [...EQUIPOS_INICIALES];
    cantidadNormales = JORNADAS_INICIALES;
    filtroEquipo = "todos";
    filtroEstado = "todos";

    reiniciarTorneo();

    $("equipos").value = EQUIPOS.join("\n");
    $("cantidadJornadas").value = cantidadNormales;

    mostrarTodo();
    mostrarMensaje("El torneo se reinició por completo.");
}

// ==============================
// CREAR PARTIDOS Y FIXTURE ROUND-ROBIN
// ==============================

function crearPartido(local, visita, jornada, tipo = "normal") {
    return {
        id: siguienteId++,
        local,
        visita,
        jornada,
        tipo,
        golesLocal: "",
        golesVisita: "",
        guardado: false
    };
}

// Método del círculo: genera las fechas de un todos contra todos.
function generarRondas(equipos) {
    const lista = [...equipos];
    if (lista.length % 2 !== 0) lista.push(null); // descanso si es impar

    const n = lista.length;
    const rondas = [];

    for (let r = 0; r < n - 1; r++) {
        const ronda = [];

        for (let i = 0; i < n / 2; i++) {
            const a = lista[i];
            const b = lista[n - 1 - i];

            if (a && b) {
                ronda.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
            }
        }

        rondas.push(ronda);
        lista.splice(1, 0, lista.pop());
    }

    return rondas;
}

function crearTorneo() {
    const cantidad = Number($("cantidadJornadas").value);

    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 20) {
        mostrarMensaje("Las jornadas deben estar entre 1 y 20.");
        return;
    }

    const lectura = leerEquipos();

    if (lectura.error) {
        mostrarMensaje(lectura.error);
        return;
    }

    if (torneoGenerado && !confirm(
        "Se borrarán los resultados anteriores. ¿Continuar?"
    )) {
        return;
    }

    EQUIPOS = [...lectura.nombres];
    $("equipos").value = EQUIPOS.join("\n");

    cantidadNormales = cantidad;
    reiniciarTorneo();
    torneoGenerado = true;

    const rondas = generarRondas(EQUIPOS);

    for (let jornada = 1; jornada <= cantidadNormales; jornada++) {
        rondas.forEach(ronda => {
            ronda.forEach(([a, b]) => {
                // En jornadas pares se invierte la localía.
                const [local, visita] = jornada % 2 === 0 ? [b, a] : [a, b];
                partidos.push(crearPartido(local, visita, jornada, "normal"));
            });
        });
    }

    sincronizarFases();
    mostrarTodo();
    mostrarMensaje("Torneo generado correctamente.");
}

// ==============================
// TABLA DE POSICIONES
// Solo cuentan jornadas normales y extra.
// ==============================

function calcularTabla(tipos = ["normal", "extra"]) {
    const tabla = {};

    EQUIPOS.forEach(equipo => {
        tabla[equipo] = {
            equipo, pts: 0, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, dg: 0
        };
    });

    partidos.forEach(partido => {
        if (!partido.guardado || !tipos.includes(partido.tipo)) return;

        const local = tabla[partido.local];
        const visita = tabla[partido.visita];
        if (!local || !visita) return;

        const gl = Number(partido.golesLocal);
        const gv = Number(partido.golesVisita);

        local.pj++;
        visita.pj++;
        local.gf += gl;
        local.gc += gv;
        visita.gf += gv;
        visita.gc += gl;

        if (gl > gv) {
            local.g++;
            local.pts += 3;
            visita.p++;
        } else if (gl < gv) {
            visita.g++;
            visita.pts += 3;
            local.p++;
        } else {
            local.e++;
            visita.e++;
            local.pts++;
            visita.pts++;
        }
    });

    Object.values(tabla).forEach(equipo => {
        equipo.dg = equipo.gf - equipo.gc;
    });

    return Object.values(tabla).sort((a, b) =>
        b.pts - a.pts ||
        b.dg - a.dg ||
        b.gf - a.gf ||
        b.g - a.g ||
        a.equipo.localeCompare(b.equipo)
    );
}

function mostrarTabla() {
    const cuerpo = $("tabla").querySelector("tbody");

    cuerpo.innerHTML = calcularTabla().map((equipo, indice) => `
        <tr>
            <td>${indice + 1}</td>
            <td>${escaparHTML(equipo.equipo)}</td>
            <td>${equipo.pts}</td>
            <td>${equipo.pj}</td>
            <td>${equipo.g}</td>
            <td>${equipo.e}</td>
            <td>${equipo.p}</td>
            <td>${equipo.gf}</td>
            <td>${equipo.gc}</td>
            <td>${formatoDG(equipo.dg)}</td>
        </tr>
    `).join("");
}

// ==============================
// ESTADÍSTICAS
// ==============================

function calcularEstadisticas() {
    const tabla = calcularTabla();
    const conPartidos = tabla.filter(e => e.pj > 0);
    const jugados = partidos.filter(p => p.guardado);

    let ataque = null;
    let defensa = null;

    if (conPartidos.length > 0) {
        const maxGF = Math.max(...conPartidos.map(e => e.gf));
        const minGC = Math.min(...conPartidos.map(e => e.gc));

        ataque = {
            equipos: conPartidos.filter(e => e.gf === maxGF).map(e => e.equipo),
            valor: maxGF
        };

        defensa = {
            equipos: conPartidos.filter(e => e.gc === minGC).map(e => e.equipo),
            valor: minGC
        };
    }

    // La goleada se busca en todos los partidos jugados (incluida la final).
    let goleada = null;

    jugados.forEach(p => {
        const gl = Number(p.golesLocal);
        const gv = Number(p.golesVisita);
        const diferencia = Math.abs(gl - gv);

        if (diferencia === 0) return;

        if (
            !goleada ||
            diferencia > goleada.diferencia ||
            (diferencia === goleada.diferencia && gl + gv > goleada.total)
        ) {
            goleada = {
                diferencia,
                total: gl + gv,
                local: p.local,
                visita: p.visita,
                gl,
                gv,
                jornada: nombreJornada(p)
            };
        }
    });

    return { ataque, defensa, goleada };
}

function mostrarEstadisticas() {
    const { ataque, defensa, goleada } = calcularEstadisticas();

    const tarjeta = (icono, titulo, principal, detalle) => `
        <div class="estadistica">
            <div class="icono">${icono}</div>
            <small>${titulo}</small>
            <strong>${principal}</strong>
            <em>${detalle}</em>
        </div>
    `;

    const textoEquipos = lista => lista.map(escaparHTML).join(" / ");

    $("estadisticas").innerHTML = [
        ataque
            ? tarjeta("🔥", "Mejor ataque", textoEquipos(ataque.equipos),
                `${ataque.valor} goles a favor`)
            : tarjeta("🔥", "Mejor ataque", "—", "Sin datos aún"),

        defensa
            ? tarjeta("🛡️", "Mejor defensa", textoEquipos(defensa.equipos),
                `${defensa.valor} goles en contra`)
            : tarjeta("🛡️", "Mejor defensa", "—", "Sin datos aún"),

        goleada
            ? tarjeta("💥", "Goleada del torneo",
                `${escaparHTML(goleada.local)} ${goleada.gl} - ${goleada.gv} ${escaparHTML(goleada.visita)}`,
                escaparHTML(goleada.jornada))
            : tarjeta("💥", "Goleada del torneo", "—", "Sin goleadas aún")
    ].join("");
}

// ==============================
// FILTROS
// ==============================

function coincideFiltro(partido) {
    if (
        filtroEquipo !== "todos" &&
        partido.local !== filtroEquipo &&
        partido.visita !== filtroEquipo
    ) {
        return false;
    }

    if (filtroEstado === "pendientes") return !partido.guardado;
    if (filtroEstado === "jugados") return partido.guardado;

    return true;
}

function actualizarControlesFiltro() {
    if (filtroEquipo !== "todos" && !EQUIPOS.includes(filtroEquipo)) {
        filtroEquipo = "todos";
    }

    $("filtroEquipo").innerHTML =
        `<option value="todos">Todos los equipos</option>` +
        EQUIPOS.map(equipo =>
            `<option value="${escaparHTML(equipo)}">${escaparHTML(equipo)}</option>`
        ).join("");

    $("filtroEquipo").value = filtroEquipo;

    $("filtroEstado").querySelectorAll("button").forEach(boton => {
        boton.classList.toggle("activo", boton.dataset.estado === filtroEstado);
    });
}

// ==============================
// MOSTRAR PARTIDOS
// ==============================

function nombreJornada(partido) {
    if (partido.tipo === "extra") return "Jornada extra";

    if (partido.tipo === "final") {
        return partido.jornada === 1 ? "Final - Ida" : "Final - Vuelta";
    }

    return `Jornada ${partido.jornada}`;
}

function tarjetaPartido(p) {
    const editando = editandoId === p.id;
    const bloqueado = p.guardado && !editando;
    const borrador = borradores[p.id] || {};
    const valorLocal = borrador.golesLocal ?? p.golesLocal;
    const valorVisita = borrador.golesVisita ?? p.golesVisita;

    let acciones;

    if (editando) {
        acciones = `
            <button type="button" data-guardar="${p.id}">Guardar cambios</button>
            <button type="button" class="secundario" data-cancelar="${p.id}">Cancelar</button>
        `;
    } else if (p.guardado) {
        acciones = `
            <span class="registrado">✔ Registrado</span>
            <button type="button" class="mini secundario" data-editar="${p.id}">✏️ Editar</button>
        `;
    } else {
        acciones = `<button type="button" data-guardar="${p.id}">Guardar</button>`;
    }

    return `
        <div class="partido ${editando ? "editando" : ""}">
            <span class="equipo local">${escaparHTML(p.local)}</span>

            <input
                type="number" min="0" step="1" inputmode="numeric"
                aria-label="Goles de ${escaparHTML(p.local)}"
                value="${escaparHTML(valorLocal)}"
                data-id="${p.id}" data-campo="golesLocal"
                ${bloqueado ? "disabled" : ""}
            >

            <span class="sep">:</span>

            <input
                type="number" min="0" step="1" inputmode="numeric"
                aria-label="Goles de ${escaparHTML(p.visita)}"
                value="${escaparHTML(valorVisita)}"
                data-id="${p.id}" data-campo="golesVisita"
                ${bloqueado ? "disabled" : ""}
            >

            <span class="equipo visita">${escaparHTML(p.visita)}</span>

            <div class="acciones">${acciones}</div>
        </div>
    `;
}

function mostrarPartidos() {
    const contenedor = $("partidos");
    const resumen = $("resumenFiltro");
    const scroll = contenedor.scrollTop;

    if (!torneoGenerado || partidos.length === 0) {
        contenedor.innerHTML = `<p class="vacio">Genera el torneo para ver los partidos.</p>`;
        resumen.textContent = "";
        return;
    }

    const visibles = partidos.filter(coincideFiltro);
    resumen.textContent = `Mostrando ${visibles.length} de ${partidos.length} partidos`;

    if (visibles.length === 0) {
        contenedor.innerHTML = `<p class="vacio">No hay partidos con este filtro.</p>`;
        return;
    }

    const grupos = new Map();

    visibles.forEach(partido => {
        const titulo = nombreJornada(partido);
        if (!grupos.has(titulo)) grupos.set(titulo, []);
        grupos.get(titulo).push(partido);
    });

    contenedor.innerHTML = [...grupos].map(([titulo, lista]) => `
        <h3 class="jornada-titulo">${escaparHTML(titulo)}</h3>
        ${lista.map(tarjetaPartido).join("")}
    `).join("");

    contenedor.scrollTop = scroll;
}

// ==============================
// GUARDAR / EDITAR RESULTADOS
// ==============================

function iniciarEdicion(id) {
    if (editandoId !== null) delete borradores[editandoId];

    editandoId = id;
    delete borradores[id];
    mostrarPartidos();
}

function cancelarEdicion() {
    if (editandoId !== null) delete borradores[editandoId];

    editandoId = null;
    mostrarPartidos();
}

function guardarResultado(id) {
    const partido = partidos.find(p => p.id === id);
    if (!partido) return;

    const entradaLocal = document.querySelector(
        `#partidos [data-id="${id}"][data-campo="golesLocal"]`
    );
    const entradaVisita = document.querySelector(
        `#partidos [data-id="${id}"][data-campo="golesVisita"]`
    );

    if (!entradaLocal || !entradaVisita) return;

    const gl = entradaLocal.value.trim();
    const gv = entradaVisita.value.trim();

    if (
        gl === "" ||
        gv === "" ||
        !Number.isSafeInteger(Number(gl)) ||
        !Number.isSafeInteger(Number(gv)) ||
        Number(gl) < 0 ||
        Number(gv) < 0
    ) {
        mostrarMensaje("Ingresa dos resultados válidos desde cero.");
        return;
    }

    const reedicion = partido.guardado;
    const copia = reedicion
        ? JSON.stringify({ partidos, siguienteId, golOroGanador })
        : null;
    const campeonPrevio = campeon;

    partido.golesLocal = Number(gl);
    partido.golesVisita = Number(gv);
    partido.guardado = true;

    sincronizarFases();

    // Si la corrección elimina partidos ya jugados de fases posteriores, se pide confirmación.
    if (reedicion && fasesEliminadas > 0 && !confirm(
        `Este cambio altera las fases siguientes y se borrarán ${fasesEliminadas} resultado(s) ya registrado(s) de la jornada extra o la final.\n\n¿Deseas continuar?`
    )) {
        const anterior = JSON.parse(copia);
        partidos = anterior.partidos;
        siguienteId = anterior.siguienteId;
        golOroGanador = anterior.golOroGanador;

        sincronizarFases();
        mostrarTodo();
        mostrarMensaje("Edición cancelada. No se modificó nada.");
        return;
    }

    delete borradores[id];
    editandoId = null;

    mostrarTodo();

    if (reedicion) {
        mostrarMensaje(
            fasesEliminadas > 0
                ? "Resultado actualizado. Se reajustaron las fases siguientes."
                : "Resultado actualizado. Tabla y campeonato recalculados."
        );
    } else {
        mostrarMensaje("Resultado guardado.");
    }

    if (campeon && campeon !== campeonPrevio) {
        mostrarAnimacionCampeon(campeon);
    }
}

// ==============================
// COMPROBAR FASES
// ==============================

function partidosPorCiclo(cantidadEquipos) {
    return cantidadEquipos * (cantidadEquipos - 1) / 2;
}

function normalesCompletas() {
    const normales = partidos.filter(p => p.tipo === "normal");
    const esperados = cantidadNormales * partidosPorCiclo(EQUIPOS.length);

    return normales.length === esperados && normales.every(p => p.guardado);
}

function extraCompleta() {
    const extras = partidos.filter(p => p.tipo === "extra");
    if (extras.length === 0) return false;

    const equipos = new Set(extras.flatMap(p => [p.local, p.visita]));

    return extras.length === partidosPorCiclo(equipos.size) &&
        extras.every(p => p.guardado);
}

function finales() {
    return partidos.filter(p => p.tipo === "final");
}

function finalCompleta() {
    const lista = finales();
    return lista.length === 2 && lista.every(p => p.guardado);
}

function quitarFases(tipos) {
    const quitados = partidos.filter(p => tipos.includes(p.tipo));
    if (quitados.length === 0) return;

    fasesEliminadas += quitados.filter(p => p.guardado).length;

    if (quitados.some(p => p.id === editandoId)) editandoId = null;

    partidos = partidos.filter(p => !tipos.includes(p.tipo));
}

// ==============================
// JORNADA EXTRA Y FINAL
// ==============================

function asegurarExtra(equiposExtra) {
    const extras = partidos.filter(p => p.tipo === "extra");
    const usados = new Set(extras.flatMap(p => [p.local, p.visita]));

    const igual =
        extras.length > 0 &&
        usados.size === equiposExtra.length &&
        equiposExtra.every(equipo => usados.has(equipo));

    if (igual) return;

    quitarFases(["extra", "final"]);

    const jornada = cantidadNormales + 1;

    for (let i = 0; i < equiposExtra.length; i++) {
        for (let j = i + 1; j < equiposExtra.length; j++) {
            partidos.push(
                crearPartido(equiposExtra[i], equiposExtra[j], jornada, "extra")
            );
        }
    }
}

function asegurarFinal(finalistas) {
    const [equipoA, equipoB] = finalistas;
    const actuales = finales();

    const mismaFinal =
        actuales.length === 2 &&
        actuales.every(p =>
            [equipoA, equipoB].includes(p.local) &&
            [equipoA, equipoB].includes(p.visita)
        );

    if (mismaFinal) return;

    quitarFases(["final"]);
    golOroGanador = null;

    partidos.push(
        crearPartido(equipoA, equipoB, 1, "final"),
        crearPartido(equipoB, equipoA, 2, "final")
    );
}

// ==============================
// EVALUACIÓN DEL CAMPEONATO
// Se recalcula completo tras cada guardado o edición.
// ==============================

function coronar(equipo, detalle = "") {
    campeon = equipo;
    mensajeCampeonato = `¡${equipo} es el campeón del torneo!${detalle}`;
}

function resolverFinal() {
    const ida = finales().find(p => p.jornada === 1);
    const vuelta = finales().find(p => p.jornada === 2);

    if (!ida || !vuelta) return;

    const equipoA = ida.local;
    const equipoB = ida.visita;

    const golesA = Number(ida.golesLocal) + Number(vuelta.golesVisita);
    const golesB = Number(ida.golesVisita) + Number(vuelta.golesLocal);

    if (golesA !== golesB) {
        golOroGanador = null;
        coronar(golesA > golesB ? equipoA : equipoB);
        return;
    }

    // Global empatado: gol de oro elegido manualmente.
    if ([equipoA, equipoB].includes(golOroGanador)) {
        coronar(golOroGanador, " (gol de oro)");
        return;
    }

    golOroGanador = null;
    golDeOroPendiente = true;
    golDeOroEquipos = [equipoA, equipoB];
    mensajeCampeonato =
        "El global terminó empatado. Selecciona al ganador del gol de oro.";
}

function evaluarFases() {
    if (!torneoGenerado) {
        mensajeCampeonato = MSG_INICIAL;
        return;
    }

    if (!normalesCompletas()) {
        quitarFases(["extra", "final"]);
        golOroGanador = null;
        mensajeCampeonato = "Registra los resultados de las jornadas normales.";
        return;
    }

    const tablaNormal = calcularTabla(["normal"]);
    const lideres = tablaNormal.filter(e => e.pts === tablaNormal[0].pts);

    // Un único líder: campeón directo.
    if (lideres.length === 1) {
        quitarFases(["extra", "final"]);
        golOroGanador = null;
        coronar(lideres[0].equipo);
        return;
    }

    let finalistas;

    if (lideres.length >= 3) {
        // Tres o más empatados arriba: jornada extra solo entre ellos.
        const equiposExtra = EQUIPOS.filter(e =>
            lideres.some(l => l.equipo === e)
        );

        asegurarExtra(equiposExtra);

        if (!extraCompleta()) {
            quitarFases(["final"]);
            golOroGanador = null;
            mensajeCampeonato =
                `Empate en puntos entre ${equiposExtra.join(", ")}. Completa la jornada extra.`;
            return;
        }

        const tablaExtra = calcularTabla(["normal", "extra"]);
        const lideresExtra = tablaExtra.filter(e => e.pts === tablaExtra[0].pts);

        if (lideresExtra.length === 1) {
            quitarFases(["final"]);
            golOroGanador = null;
            coronar(lideresExtra[0].equipo);
            return;
        }

        finalistas = tablaExtra.slice(0, 2).map(e => e.equipo);
    } else {
        // Empate de dos en puntos: pasan a la final.
        quitarFases(["extra"]);
        finalistas = tablaNormal.slice(0, 2).map(e => e.equipo);
    }

    asegurarFinal(finalistas);

    const [equipoA, equipoB] = finalistas;

    if (!finalCompleta()) {
        golOroGanador = null;
        mensajeCampeonato =
            `Final ida y vuelta entre ${equipoA} y ${equipoB}. Completa los dos partidos.`;
        return;
    }

    resolverFinal();
}

function sincronizarFases() {
    campeon = null;
    golDeOroPendiente = false;
    golDeOroEquipos = [];
    fasesEliminadas = 0;

    evaluarFases();
}

// ==============================
// ANIMACIÓN DE CAMPEÓN
// ==============================

function mostrarAnimacionCampeon(equipo) {
    $("animacionCampeon")?.remove();

    const overlay = document.createElement("div");
    overlay.id = "animacionCampeon";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Campeón del torneo");

    overlay.innerHTML = `
        <div class="campeon-contenido">
            <div class="campeon-trofeo">🏆</div>
            <h1>¡TENEMOS CAMPEÓN!</h1>
            <h2>${escaparHTML(equipo)}</h2>
            <p>¡Felicitaciones por ganar el torneo!</p>
            <button type="button" id="cerrarAnimacion">Continuar</button>
        </div>
        <div class="campeon-confeti"></div>
    `;

    document.body.appendChild(overlay);

    const boton = $("cerrarAnimacion");
    boton.addEventListener("click", () => overlay.remove());
    boton.focus();
}

// ==============================
// ESTADO DEL CAMPEONATO
// ==============================

function mostrarEstadoCampeonato() {
    const caja = $("estadoCampeonato");

    if (golDeOroPendiente) {
        caja.innerHTML = `
            <p><strong>La final terminó empatada en el global.</strong></p>
            <p>Selecciona al ganador del gol de oro:</p>
            <div class="gol-oro">
                ${golDeOroEquipos.map(equipo => `
                    <button type="button" data-gol-oro="${escaparHTML(equipo)}">
                        ${escaparHTML(equipo)}
                    </button>
                `).join("")}
            </div>
        `;
        return;
    }

    caja.textContent = mensajeCampeonato;
}

function elegirGolDeOro(equipo) {
    if (!golDeOroEquipos.includes(equipo)) return;

    const campeonPrevio = campeon;

    golOroGanador = equipo;
    sincronizarFases();
    mostrarTodo();

    if (campeon && campeon !== campeonPrevio) {
        mostrarAnimacionCampeon(campeon);
    }
}

// ==============================
// EXPORTAR CSV
// ==============================

function exportarCSV() {
    const tabla = calcularTabla();

    const filas = [
        ["Pos", "Equipo", "PTS", "PJ", "G", "E", "P", "GF", "GC", "DG"],
        ...tabla.map((e, i) => [
            i + 1, e.equipo, e.pts, e.pj, e.g, e.e, e.p, e.gf, e.gc, e.dg
        ])
    ];

    const contenido = filas.map(fila =>
        fila.map(valor => `"${String(valor).replace(/"/g, '""')}"`).join(";")
    ).join("\r\n");

    const archivo = new Blob(["\uFEFF" + contenido], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");

    enlace.href = url;
    enlace.download = "tabla_torneo.csv";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

    mostrarToast("⬇️ Tabla exportada a CSV");
}

// ==============================
// COPIAR TABLA PARA WHATSAPP
// ==============================

function textoWhatsApp() {
    const tabla = calcularTabla();
    const medallas = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣"];
    const { ataque, defensa, goleada } = calcularEstadisticas();

    const lineas = [
        "🏆 *TORNEO DE EQUIPOS*",
        "📊 *Tabla de posiciones*",
        ""
    ];

    tabla.forEach((e, i) => {
        lineas.push(
            `${medallas[i] || `${i + 1}.`} *${e.equipo}* · ${e.pts} pts · PJ ${e.pj} · ${e.g}G ${e.e}E ${e.p}P · DG ${formatoDG(e.dg)}`
        );
    });

    if (ataque || defensa || goleada) {
        lineas.push("");
        if (ataque) {
            lineas.push(`🔥 Mejor ataque: ${ataque.equipos.join(" / ")} (${ataque.valor} GF)`);
        }
        if (defensa) {
            lineas.push(`🛡️ Mejor defensa: ${defensa.equipos.join(" / ")} (${defensa.valor} GC)`);
        }
        if (goleada) {
            lineas.push(`💥 Goleada: ${goleada.local} ${goleada.gl}-${goleada.gv} ${goleada.visita}`);
        }
    }

    if (campeon) {
        lineas.push("", `👑 *Campeón: ${campeon}*`);
    }

    return lineas.join("\n");
}

function copiarConRespaldo(texto) {
    const area = document.createElement("textarea");

    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";

    document.body.appendChild(area);
    area.select();

    const copiado = document.execCommand("copy");
    area.remove();

    if (!copiado) throw new Error("No se pudo copiar");
}

async function copiarWhatsApp() {
    const texto = textoWhatsApp();

    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(texto);
        } else {
            copiarConRespaldo(texto);
        }

        mostrarToast("✅ Tabla copiada. Pégala en WhatsApp.");
    } catch (error) {
        try {
            copiarConRespaldo(texto);
            mostrarToast("✅ Tabla copiada. Pégala en WhatsApp.");
        } catch (errorRespaldo) {
            mostrarToast("❌ No se pudo copiar la tabla.");
        }
    }
}

// ==============================
// ACTUALIZAR INTERFAZ
// ==============================

function mostrarTodo() {
    mostrarTabla();
    mostrarEstadisticas();
    actualizarControlesFiltro();
    mostrarPartidos();
    mostrarEstadoCampeonato();
    guardarEstado();
}

// ==============================
// EVENTOS
// ==============================

$("actualizarEquipos").addEventListener("click", actualizarEquipos);
$("generarFixture").addEventListener("click", crearTorneo);
$("reiniciarTodo").addEventListener("click", reiniciarTodo);
$("exportarCSV").addEventListener("click", exportarCSV);
$("copiarWhatsApp").addEventListener("click", copiarWhatsApp);

$("filtroEquipo").addEventListener("change", (evento) => {
    filtroEquipo = evento.target.value;
    mostrarPartidos();
    guardarEstado();
});

$("filtroEstado").addEventListener("click", (evento) => {
    const boton = evento.target.closest("button[data-estado]");
    if (!boton) return;

    filtroEstado = boton.dataset.estado;
    actualizarControlesFiltro();
    mostrarPartidos();
    guardarEstado();
});

$("partidos").addEventListener("click", (evento) => {
    const boton = evento.target.closest("button");
    if (!boton) return;

    if (boton.dataset.guardar) {
        guardarResultado(Number(boton.dataset.guardar));
    } else if (boton.dataset.editar) {
        iniciarEdicion(Number(boton.dataset.editar));
    } else if (boton.dataset.cancelar) {
        cancelarEdicion();
    }
});

// Conserva lo escrito aunque la lista se vuelva a dibujar.
$("partidos").addEventListener("input", (evento) => {
    const entrada = evento.target;
    if (!entrada.dataset.id) return;

    const id = entrada.dataset.id;
    borradores[id] = borradores[id] || {};
    borradores[id][entrada.dataset.campo] = entrada.value;
});

$("partidos").addEventListener("keydown", (evento) => {
    if (evento.key === "Enter" && evento.target.dataset.id) {
        evento.preventDefault();
        guardarResultado(Number(evento.target.dataset.id));
    }
});

$("estadoCampeonato").addEventListener("click", (evento) => {
    const boton = evento.target.closest("button[data-gol-oro]");
    if (boton) elegirGolDeOro(boton.dataset.golOro);
});

document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") $("animacionCampeon")?.remove();
});

// ==============================
// INICIO
// ==============================

const progresoRecuperado = cargarEstado();

$("equipos").value = EQUIPOS.join("\n");
$("cantidadJornadas").value = cantidadNormales;

sincronizarFases();
mostrarTodo();

if (progresoRecuperado && torneoGenerado) {
    mostrarMensaje("Se recuperó tu progreso guardado.");
}
