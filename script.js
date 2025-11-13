// Rutas del modelo de Teachable Machine
const MODEL_URL_LOCAL = './tm-my-audio-model/'; // Carpeta local
const MODEL_URL_REMOTE = 'https://teachablemachine.withgoogle.com/models/AC002niFZ/'; // Link remoto

let recognizer;
let isListening = false;
let clapCount = 0;
let lampState = false;
let lastClapTime = 0;
const CLAP_COOLDOWN = 800; // ms - tiempo entre detecciones
let classLabels = [];
let modelSource = ''; // Para saber de dónde se cargó el modelo
let backgroundColors = [
    'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
    'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
    'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
    'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
    'linear-gradient(135deg, #30cfd0 0%, #330867 100%)',
    'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)',
    'linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)'
];
let currentBgIndex = 0;

// Intentar cargar el modelo desde una URL específica
async function tryLoadModel(modelURL) {
    try {
        const checkpointURL = modelURL + 'model.json'; // model topology
        const metadataURL = modelURL + 'metadata.json'; // model metadata
        
        // Crear el reconocedor usando speechCommands
        const testRecognizer = speechCommands.create(
            'BROWSER_FFT', // fourier transform type, not useful to change
            undefined, // speech commands vocabulary feature, not useful for your models
            checkpointURL,
            metadataURL
        );
        
        // Verificar que el modelo y metadata se cargaron correctamente
        await testRecognizer.ensureModelLoaded();
        
        return testRecognizer;
    } catch (error) {
        throw error;
    }
}

// Crear el modelo (siguiendo el patrón de Teachable Machine)
async function createModel() {
    // Intentar primero con la carpeta local
    updateStatus('Cargando modelo local...', false);
    try {
        console.log('Intentando cargar modelo desde carpeta local:', MODEL_URL_LOCAL);
        recognizer = await tryLoadModel(MODEL_URL_LOCAL);
        modelSource = 'local';
        console.log('✅ Modelo cargado desde carpeta local');
    } catch (localError) {
        console.warn('No se pudo cargar el modelo local:', localError);
        console.log('Intentando cargar modelo desde link remoto:', MODEL_URL_REMOTE);
        
        // Si falla, intentar con el link remoto
        try {
            updateStatus('Cargando modelo remoto...', false);
            recognizer = await tryLoadModel(MODEL_URL_REMOTE);
            modelSource = 'remote';
            console.log('✅ Modelo cargado desde link remoto');
        } catch (remoteError) {
            console.error('Error al cargar el modelo remoto:', remoteError);
            updateStatus('Error al cargar el modelo', false);
            return null;
        }
    }
    
    try {
        // Obtener las etiquetas de las clases
        classLabels = recognizer.wordLabels();
        console.log('Modelo cargado exitosamente desde:', modelSource);
        console.log('Clases disponibles:', classLabels);
        console.log('Total de clases:', classLabels.length);
        
        // Mostrar información de todas las clases
        console.log('Todas las clases del modelo:');
        classLabels.forEach((label, index) => {
            console.log(`  Índice ${index}: "${label}"`);
        });
        
        // Buscar "Class 2" en cualquier índice
        const class2Index = classLabels.findIndex(label => 
            label.toLowerCase().includes('class 2') || 
            label.toLowerCase().includes('clase 2')
        );
        
        if (class2Index !== -1) {
            console.log(`✅ "Class 2" encontrada en el índice ${class2Index}`);
        } else if (classLabels.length > 2) {
            console.log('Clase en índice 2:', classLabels[2]);
        } else {
            console.warn('No se encontró "Class 2" y el modelo tiene menos de 3 clases.');
        }
        
        updateStatus(`Modelo cargado (${modelSource}). Listo para escuchar`, true);
        return recognizer;
    } catch (error) {
        console.error('Error al procesar el modelo:', error);
        updateStatus('Error al procesar el modelo', false);
        return null;
    }
}

// Inicializar el modelo
async function initModel() {
    recognizer = await createModel();
    return recognizer !== null;
}

// Cambiar fondo
function changeBackground() {
    currentBgIndex = (currentBgIndex + 1) % backgroundColors.length;
    document.body.style.background = backgroundColors[currentBgIndex];
}

// Alternar lámpara
function toggleLamp() {
    lampState = !lampState;
    const lamp = document.getElementById('lamp');
    const lampLight = document.getElementById('lamp-light');
    
    if (lampState) {
        lamp.classList.add('on');
        lampLight.style.display = 'block';
    } else {
        lamp.classList.remove('on');
        lampLight.style.display = 'none';
    }
}

// Manejar detección de clase 2 (aplauso)
function handleClap() {
    const now = Date.now();
    
    // Verificar cooldown para evitar múltiples activaciones
    if (now - lastClapTime < CLAP_COOLDOWN) {
        return;
    }
    
    lastClapTime = now;
    clapCount++;
    document.getElementById('clap-count').textContent = clapCount;
    
    // Alternar lámpara (se enciende si está apagada, se apaga si está encendida)
    toggleLamp();
    
    // Cambiar fondo
    changeBackground();
    
    // Feedback visual
    const house = document.querySelector('.house');
    house.style.transform = 'scale(1.02)';
    setTimeout(() => {
        house.style.transform = 'scale(1)';
    }, 200);
    
    console.log(`Aplauso detectado! Lámpara: ${lampState ? 'ENCENDIDA' : 'APAGADA'}`);
}

// Iniciar reconocimiento
async function startListening() {
    if (isListening) return;
    
    try {
        if (!recognizer) {
            updateStatus('Error: Modelo no cargado', false);
            alert('El modelo no se cargó correctamente. Verifica la consola para más detalles.');
            return;
        }
        
        if (classLabels.length === 0) {
            classLabels = recognizer.wordLabels();
        }
        
        console.log('Iniciando reconocimiento. Clases:', classLabels);
        console.log('Buscando clase 2:', classLabels[2] || 'No disponible');
        
        // listen() toma dos argumentos:
        // 1. Una función callback que se invoca cuando se reconoce una palabra
        // 2. Un objeto de configuración con campos ajustables
        recognizer.listen(result => {
            const scores = result.scores; // probabilidad de predicción para cada clase
            
            // Obtener todas las clases con sus probabilidades
            const predictions = [];
            for (let i = 0; i < classLabels.length; i++) {
                predictions.push({
                    class: classLabels[i],
                    score: scores[i],
                    index: i
                });
            }
            
            // Ordenar por probabilidad
            predictions.sort((a, b) => b.score - a.score);
            
            const topPrediction = predictions[0];
            const maxScore = topPrediction.score;
            const predictedClass = topPrediction.class;
            const predictedIndex = topPrediction.index;
            
            // Mostrar todas las predicciones en consola para debugging
            console.log('Predicciones:', predictions.map(p => 
                `${p.class} (${(p.score * 100).toFixed(1)}%)`
            ).join(', '));
            
            // Mostrar predicción actual en la interfaz
            document.getElementById('prediction').textContent = 
                `${predictedClass} (${(maxScore * 100).toFixed(1)}%)`;
            
            // Detectar "Class 2" - puede estar en cualquier índice
            // Buscar por nombre de clase que contenga "Class 2" o índice 2
            const isClass2ByName = predictedClass.toLowerCase().includes('class 2') || 
                                  predictedClass.toLowerCase().includes('clase 2');
            const isClass2ByIndex = predictedIndex === 2;
            const isClass2 = isClass2ByName || isClass2ByIndex;
            
            // Si detecta "Class 2" con alta confianza (umbral ajustable)
            if (isClass2 && maxScore > 0.7) {
                console.log(`✅ Clase 2 detectada! "${predictedClass}" (índice ${predictedIndex}) - Probabilidad: ${(maxScore * 100).toFixed(1)}%`);
                handleClap();
            } else if (isClass2) {
                console.log(`⚠️ Clase 2 detectada pero con baja confianza: ${(maxScore * 100).toFixed(1)}% (umbral: 70%)`);
            }
            
            // Mostrar en consola el score de todas las clases para debugging
            if (scores.length > 0) {
                const scoresStr = classLabels.map((label, idx) => 
                    `${label}: ${(scores[idx] * 100).toFixed(1)}%`
                ).join(' | ');
                // Solo mostrar cada 10 frames para no saturar la consola
                if (Math.random() < 0.1) {
                    console.log('Scores:', scoresStr);
                }
            }
        }, {
            includeSpectrogram: true, // en caso de que listen deba retornar result.spectrogram
            probabilityThreshold: 0.75,
            invokeCallbackOnNoiseAndUnknown: true,
            overlapFactor: 0.50 // probablemente quieras entre 0.5 y 0.75
        });
        
        isListening = true;
        updateStatus('Escuchando... 👏', true);
        document.getElementById('start-btn').disabled = true;
        document.getElementById('stop-btn').disabled = false;
        
        console.log('Reconocimiento iniciado correctamente');
        
    } catch (error) {
        console.error('Error al iniciar reconocimiento:', error);
        updateStatus('Error al iniciar reconocimiento', false);
        alert('Error al iniciar el reconocimiento: ' + error.message);
    }
}

// Detener reconocimiento
function stopListening() {
    if (!isListening) return;
    
    if (recognizer && recognizer.isListening()) {
        recognizer.stopListening();
    }
    
    isListening = false;
    updateStatus('Detenido', false);
    document.getElementById('start-btn').disabled = false;
    document.getElementById('stop-btn').disabled = true;
    document.getElementById('prediction').textContent = '-';
}

// Actualizar estado
function updateStatus(text, active) {
    document.getElementById('status-text').textContent = text;
    const indicator = document.getElementById('status-indicator');
    if (active) {
        indicator.classList.add('active');
    } else {
        indicator.classList.remove('active');
    }
}

// Inicializar lámpara apagada
function initLamp() {
    const lamp = document.getElementById('lamp');
    const lampLight = document.getElementById('lamp-light');
    lamp.classList.remove('on');
    lampLight.style.display = 'none';
    lampState = false;
}

// Event listeners
document.getElementById('start-btn').addEventListener('click', startListening);
document.getElementById('stop-btn').addEventListener('click', stopListening);

// Inicializar cuando se carga la página
window.addEventListener('load', async () => {
    initLamp();
    await initModel();
    
    // Cambiar fondo automáticamente cada 10 segundos
    setInterval(changeBackground, 10000);
});
