"use strict";

const $ = (id) => document.getElementById(id);

let EQUIPOS = ["YAYO", "LEO", "SEBAS"];
let partidos = [];
let siguienteId = 1;
let torneoGenerado = false;
let cantidadNormales = 3;
let jornadaExtraCreada = false;
let finalCreada = false;
let campeon = null;
let golDeOroPendiente = false;
let mensajeCampeonato = "Genera el torneo para comenzar.";

// ==============================
// MENSAJES
// ==============================

function mostrarMensaje(texto) {
    $("mensaje").textContent = texto;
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

// ==============================
// EDITOR DE EQUIPOS
// Mínimo 2 equipos, máximo 3
// ==============================

function actualizarEquipos() {
    const nombres = $("equipos").value
        .split(/\r?\n/)
        .map(nombre => nombre.trim().toUpperCase())
        .filter(Boolean);

    if (nombres.length < 2 || nombres.length > 3) {
        mostrarMensaje("Debes ingresar mínimo 2 y máximo 3 equipos.");
        return;
    }

    if (new Set(nombres).size !== nombres.length) {
        mostrarMensaje("Los nombres de los equipos deben ser diferentes.");
        return;
    }

    if (nombres.some(nombre => nombre.length > 20)) {
        mostrarMensaje("Cada nombre debe tener máximo 20 caracteres.");
        return;
    }

    if (torneoGenerado && !confirm(
        "Cambiar los equipos borrará los resultados actuales. ¿Deseas continuar?"
    )) {
        $("equipos").value = EQUIPOS.join("\n");
        return;
    }

    EQUIPOS = [...nombres];
    $("equipos").value = EQUIPOS.join("\n");

    reiniciarTorneo();
    mostrarTodo();

    mostrarMensaje("Equipos actualizados. Ahora pulsa Generar torneo.");
}

function reiniciarTorneo() {
    partidos = [];
    siguienteId = 1;
    torneoGenerado = false;
    jornadaExtraCreada = false;
    finalCreada = false;
    campeon = null;
    golDeOroPendiente = false;
    mensajeCampeonato = "Genera el torneo para comenzar.";

    $("animacionCampeon")?.remove();
}

// ==============================
// CREAR PARTIDOS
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

// ==============================
// GENERAR TORNEO
// ==============================

function crearTorneo() {
    const cantidad = Number($("cantidadJornadas").value);

    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 20) {
        mostrarMensaje("Las jornadas deben estar entre 1 y 20.");
        return;
    }

    const nombres = $("equipos").value
        .split(/\r?\n/)
        .map(nombre => nombre.trim().toUpperCase())
        .filter(Boolean);

    if (
        nombres.length < 2 ||
        nombres.length > 3 ||
        new Set(nombres).size !== nombres.length ||
        nombres.some(nombre => nombre.length > 20)
    ) {
        mostrarMensaje(
            "Revisa el editor: ingresa mínimo 2 y máximo 3 equipos con nombres diferentes."
        );
        return;
    }

    if (torneoGenerado && !confirm(
        "Se borrarán los resultados anteriores. ¿Continuar?"
    )) {
        return;
    }

    EQUIPOS = [...nombres];
    $("equipos").value = EQUIPOS.join("\n");

    cantidadNormales = cantidad;
    reiniciarTorneo();
    torneoGenerado = true;

    mensajeCampeonato = "Registra los resultados de las jornadas normales.";

    const enfrentamientos = [];

    for (let i = 0; i < EQUIPOS.length; i++) {
        for (let j = i + 1; j < EQUIPOS.length; j++) {
            enfrentamientos.push([EQUIPOS[i], EQUIPOS[j]]);
        }
    }

    for (let jornada = 1; jornada <= cantidadNormales; jornada++) {
        enfrentamientos.forEach(([equipoA, equipoB]) => {
            const local = jornada % 2 === 0 ? equipoB : equipoA;
            const visita = jornada % 2 === 0 ? equipoA : equipoB;

            partidos.push(crearPartido(local, visita, jornada, "normal"));
        });
    }

    mostrarTodo();
    mostrarMensaje("Torneo generado correctamente.");
}

// ==============================
// TABLA DE POSICIONES
// Solo cuentan jornadas normales y extra.
// La final y el gol de oro no suman puntos.
// ==============================

function calcularTabla() {
    const tabla = {};

    EQUIPOS.forEach(equipo => {
        tabla[equipo] = {
            equipo,
            pts: 0,
            pj: 0,
            g: 0,
            e: 0,
            p: 0,
            gf: 0,
            gc: 0,
            dg: 0
        };
    });

    partidos.forEach(partido => {
        if (
            !partido.guardado ||
            !["normal", "extra"].includes(partido.tipo)
        ) {
            return;
        }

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

    cuerpo.innerHTML = calcularTabla().map(equipo => `
        <tr>
            <td>${escaparHTML(equipo.equipo)}</td>
            <td>${equipo.pts}</td>
            <td>${equipo.pj}</td>
            <td>${equipo.g}</td>
            <td>${equipo.e}</td>
            <td>${equipo.p}</td>
            <td>${equipo.gf}</td>
            <td>${equipo.gc}</td>
            <td>${equipo.dg}</td>
        </tr>
    `).join("");
}

// ==============================
// MOSTRAR JORNADAS Y PARTIDOS
// ==============================

function nombreJornada(partido) {
    if (partido.tipo === "extra") return "Jornada extra";

    if (partido.tipo === "final") {
        return partido.jornada === 1
            ? "Final - Ida"
            : "Final - Vuelta";
    }

    return `Jornada ${partido.jornada}`;
}

function mostrarPartidos() {
    const contenedor = $("partidos");

    if (!torneoGenerado || partidos.length === 0) {
        contenedor.innerHTML = "<p>Genera el torneo para ver los partidos.</p>";
        return;
    }

    const grupos = {};

    partidos.forEach(partido => {
        const titulo = nombreJornada(partido);

        if (!grupos[titulo]) grupos[titulo] = [];

        grupos[titulo].push(partido);
    });

    contenedor.innerHTML = Object.entries(grupos).map(([titulo, lista]) => `
        <h3 class="jornada-titulo">${escaparHTML(titulo)}</h3>

        ${lista.map(partido => `
            <div class="partido">
                <span class="equipo local">
                    ${escaparHTML(partido.local)}
                </span>

                <input
                    type="number"
                    min="0"
                    step="1"
                    aria-label="Goles de ${escaparHTML(partido.local)}"
                    value="${partido.golesLocal}"
                    data-id="${partido.id}"
                    data-campo="golesLocal"
                    ${partido.guardado || campeon || golDeOroPendiente ? "disabled" : ""}
                >

                <span>:</span>

                <input
                    type="number"
                    min="0"
                    step="1"
                    aria-label="Goles de ${escaparHTML(partido.visita)}"
                    value="${partido.golesVisita}"
                    data-id="${partido.id}"
                    data-campo="golesVisita"
                    ${partido.guardado || campeon || golDeOroPendiente ? "disabled" : ""}
                >

                <span class="equipo visita">
                    ${escaparHTML(partido.visita)}
                </span>

                ${
                    partido.guardado
                        ? "<span>Registrado</span>"
                        : `<button type="button" data-guardar="${partido.id}"
                            ${campeon || golDeOroPendiente ? "disabled" : ""}>Guardar</button>`
                }
            </div>
        `).join("")}
    `).join("");

    contenedor.querySelectorAll("[data-guardar]").forEach(boton => {
        boton.addEventListener("click", () => {
            guardarResultado(Number(boton.dataset.guardar));
        });
    });
}

// ==============================
// GUARDAR RESULTADOS
// ==============================

function guardarResultado(id) {
    if (campeon || golDeOroPendiente) return;

    const partido = partidos.find(p => p.id === id);

    if (!partido || partido.guardado) return;

    const entradaLocal = document.querySelector(
        `[data-id="${id}"][data-campo="golesLocal"]`
    );

    const entradaVisita = document.querySelector(
        `[data-id="${id}"][data-campo="golesVisita"]`
    );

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

    partido.golesLocal = Number(gl);
    partido.golesVisita = Number(gv);
    partido.guardado = true;

    evaluarCampeonato();
    mostrarTodo();
}

// ==============================
// COMPROBAR FASES
// ==============================

function jornadaNormalCompleta() {
    const normales = partidos.filter(p => p.tipo === "normal");

    const partidosPorJornada =
        EQUIPOS.length * (EQUIPOS.length - 1) / 2;

    const cantidadEsperada = cantidadNormales * partidosPorJornada;

    return normales.length === cantidadEsperada &&
        normales.every(p => p.guardado);
}

function extraCompleta() {
    const extras = partidos.filter(p => p.tipo === "extra");

    const cantidadEsperada =
        EQUIPOS.length * (EQUIPOS.length - 1) / 2;

    return extras.length === cantidadEsperada &&
        extras.every(p => p.guardado);
}

function finales() {
    return partidos.filter(p => p.tipo === "final");
}

function finalCompleta() {
    const lista = finales();

    return lista.length === 2 && lista.every(p => p.guardado);
}

// ==============================
// JORNADA EXTRA
// ==============================

function crearJornadaExtra() {
    if (jornadaExtraCreada) return;

    jornadaExtraCreada = true;

    const jornada = cantidadNormales + 1;

    for (let i = 0; i < EQUIPOS.length; i++) {
        for (let j = i + 1; j < EQUIPOS.length; j++) {
            partidos.push(
                crearPartido(EQUIPOS[i], EQUIPOS[j], jornada, "extra")
            );
        }
    }

    mensajeCampeonato =
        "Los tres equipos empataron en puntos. Completa la jornada extra.";

    mostrarMensaje("Se creó la jornada extra.");
}

// ==============================
// FINAL IDA Y VUELTA
// ==============================

function crearFinal(equipos) {
    if (finalCreada || equipos.length < 2) return;

    finalCreada = true;

    const [equipoA, equipoB] = equipos;

    partidos.push(
        crearPartido(equipoA, equipoB, 1, "final"),
        crearPartido(equipoB, equipoA, 2, "final")
    );

    mensajeCampeonato =
        `Final ida y vuelta entre ${equipoA} y ${equipoB}.`;

    mostrarMensaje("Se creó la final ida y vuelta.");
}

// ==============================
// DEFINIR CAMPEÓN
// ==============================

function declararCampeon(equipo) {
    if (campeon) return;

    campeon = equipo;
    golDeOroPendiente = false;

    mensajeCampeonato = `¡${equipo} es el campeón del torneo!`;

    mostrarMensaje(mensajeCampeonato);
    mostrarTodo();
    mostrarAnimacionCampeon(equipo);
}

// ==============================
// ANIMACIÓN DE CAMPEÓN
// ==============================

function mostrarAnimacionCampeon(equipo) {
    $("animacionCampeon")?.remove();
    $("estiloAnimacionCampeon")?.remove();

    const estilo = document.createElement("style");
    estilo.id = "estiloAnimacionCampeon";

    estilo.textContent = `
        #animacionCampeon {
            position: fixed;
            inset: 0;
            z-index: 99999;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            background: rgba(5, 12, 8, .94);
            overflow: hidden;
            animation: aparecerCampeon .5s ease;
        }

        .campeon-contenido {
            position: relative;
            z-index: 2;
            width: min(100%, 500px);
            padding: 30px 22px;
            text-align: center;
            background: #1a2420;
            border: 2px solid #f0cf69;
            border-radius: 20px;
            box-shadow: 0 0 45px rgba(240, 207, 105, .3);
        }

        .campeon-trofeo {
            font-size: 85px;
            animation: trofeoCampeon 1.5s ease-in-out infinite alternate;
        }

        .campeon-contenido h1 {
            color: #f0cf69;
            font-size: clamp(22px, 5vw, 34px);
        }

        .campeon-contenido h2 {
            margin: 18px 0;
            color: #85e0a4;
            font-size: clamp(28px, 7vw, 45px);
            overflow-wrap: anywhere;
        }

        .campeon-contenido p {
            color: #f1f5f2;
        }

        .campeon-confeti {
            position: absolute;
            inset: -50%;
            pointer-events: none;
            opacity: .85;
            background-image:
                radial-gradient(circle, #f0cf69 2px, transparent 3px),
                radial-gradient(circle, #36a563 3px, transparent 4px),
                radial-gradient(circle, #fff 2px, transparent 3px),
                radial-gradient(circle, #e45b5b 3px, transparent 4px),
                radial-gradient(circle, #69baff 2px, transparent 3px);
            background-size: 67px 83px, 91px 107px, 73px 97px, 113px 89px, 97px 71px;
            animation: lluviaConfeti 7s linear infinite;
        }

        @keyframes aparecerCampeon {
            from { opacity: 0; }
            to { opacity: 1; }
        }

        @keyframes trofeoCampeon {
            from { transform: translateY(0) rotate(-5deg); }
            to { transform: translateY(-12px) rotate(5deg); }
        }

        @keyframes lluviaConfeti {
            from { transform: rotate(0deg) translateY(-5%); }
            to { transform: rotate(360deg) translateY(5%); }
        }

        @media (prefers-reduced-motion: reduce) {
            #animacionCampeon,
            .campeon-trofeo,
            .campeon-confeti {
                animation: none;
            }
        }
    `;

    const overlay = document.createElement("div");
    overlay.id = "animacionCampeon";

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

    document.head.appendChild(estilo);
    document.body.appendChild(overlay);

    $("cerrarAnimacion").addEventListener("click", () => {
        overlay.remove();
    });
}

// ==============================
// SELECCIÓN MANUAL DEL GOL DE ORO
// ==============================

function pedirGolDeOro(equipoA, equipoB) {
    if (campeon || golDeOroPendiente) return;

    golDeOroPendiente = true;

    mensajeCampeonato =
        "El global terminó empatado. Selecciona al ganador del gol de oro.";

    mostrarTodo();

    $("estadoCampeonato").innerHTML = `
        <p><strong>La final terminó empatada en el global.</strong></p>
        <p>Selecciona al ganador del gol de oro:</p>
        <button type="button" id="golOroA">${escaparHTML(equipoA)}</button>
        <button type="button" id="golOroB">${escaparHTML(equipoB)}</button>
    `;

    $("golOroA").addEventListener("click", () => {
        declararCampeon(equipoA);
    });

    $("golOroB").addEventListener("click", () => {
        declararCampeon(equipoB);
    });
}

// ==============================
// EVALUAR CAMPEONATO
// ==============================

function evaluarCampeonato() {
    if (!torneoGenerado || campeon || golDeOroPendiente) return;

    if (!jornadaNormalCompleta()) {
        mensajeCampeonato =
            "Registra los resultados de las jornadas normales.";
        return;
    }

    // Si la final ya existe, comprobarla primero.
    if (finalCreada) {
        if (!finalCompleta()) {
            mensajeCampeonato =
                "Completa los dos partidos de la final ida y vuelta.";
            return;
        }

        resolverFinal();
        return;
    }

    // Si existe jornada extra, esperar a que termine.
    if (jornadaExtraCreada) {
        if (!extraCompleta()) {
            mensajeCampeonato =
                "Completa todos los partidos de la jornada extra.";
            return;
        }

        const tablaExtra = calcularTabla();
        const lideresExtra = tablaExtra.filter(
            equipo => equipo.pts === tablaExtra[0].pts
        );

        // Si hay un único líder por puntos, es campeón.
        if (lideresExtra.length === 1) {
            declararCampeon(lideresExtra[0].equipo);
            return;
        }

        // Si continúa el empate, los dos primeros van a la final.
        crearFinal(tablaExtra.slice(0, 2).map(equipo => equipo.equipo));
        mostrarTodo();
        return;
    }

    // Evaluar la tabla después de las jornadas normales.
    const tabla = calcularTabla();
    const lideres = tabla.filter(
        equipo => equipo.pts === tabla[0].pts
    );

    // Un único líder por puntos: campeón directo.
    if (lideres.length === 1) {
        declararCampeon(lideres[0].equipo);
        return;
    }

    // Si los tres equipos empatan en puntos, hay jornada extra.
    if (EQUIPOS.length === 3 && lideres.length === 3) {
        crearJornadaExtra();
        mostrarTodo();
        return;
    }

    // Si empatan dos equipos, pasan a la final ida y vuelta.
    crearFinal(tabla.slice(0, 2).map(equipo => equipo.equipo));
    mostrarTodo();
}

// ==============================
// RESOLVER FINAL IDA Y VUELTA
// ==============================

function resolverFinal() {
    const lista = finales();

    if (lista.length !== 2 || !lista.every(p => p.guardado)) {
        return;
    }

    const ida = lista.find(p => p.jornada === 1);
    const vuelta = lista.find(p => p.jornada === 2);

    if (!ida || !vuelta) return;

    const equipoA = ida.local;
    const equipoB = ida.visita;

    // Sumar los goles de cada equipo en ambos partidos.
    const golesA =
        Number(ida.golesLocal) + Number(vuelta.golesVisita);

    const golesB =
        Number(ida.golesVisita) + Number(vuelta.golesLocal);

    if (golesA > golesB) {
        declararCampeon(equipoA);
        return;
    }

    if (golesB > golesA) {
        declararCampeon(equipoB);
        return;
    }

    // Si el global está empatado, se elige al ganador manualmente.
    pedirGolDeOro(equipoA, equipoB);
}

// ==============================
// EXPORTAR TABLA CSV
// ==============================

function exportarCSV() {
    const tabla = calcularTabla();

    const filas = [
        ["Equipo", "PTS", "PJ", "G", "E", "P", "GF", "GC", "DG"],
        ...tabla.map(e => [
            e.equipo,
            e.pts,
            e.pj,
            e.g,
            e.e,
            e.p,
            e.gf,
            e.gc,
            e.dg
        ])
    ];

    const contenido = filas.map(fila =>
        fila.map(valor =>
            `"${String(valor).replace(/"/g, '""')}"`
        ).join(";")
    ).join("\r\n");

    const archivo = new Blob(["\uFEFF" + contenido], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement("a");

    enlace.href = url;
    enlace.download = "tabla_torneo.csv";
    enlace.click();

    URL.revokeObjectURL(url);
}

// ==============================
// ACTUALIZAR INTERFAZ
// ==============================

function mostrarEstadoCampeonato() {
    if (golDeOroPendiente) return;

    $("estadoCampeonato").textContent = mensajeCampeonato;
}

function mostrarTodo() {
    mostrarTabla();
    mostrarPartidos();
    mostrarEstadoCampeonato();
}

// ==============================
// EVENTOS
// ==============================

$("actualizarEquipos").addEventListener("click", actualizarEquipos);
$("generarFixture").addEventListener("click", crearTorneo);
$("exportarCSV").addEventListener("click", exportarCSV);

// ==============================
// INICIO
// ==============================

$("equipos").value = EQUIPOS.join("\n");

mostrarTabla();
mostrarPartidos();
mostrarEstadoCampeonato();