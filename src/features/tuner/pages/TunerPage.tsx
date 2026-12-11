/** Tuner screen placeholder with microphone permission access. */

export function TunerPage() {
  const requestMicrophone = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log('Microphone stream obtained', stream);
    } catch (error) {
      console.error('Unable to obtain microphone stream', error);
    }
  };

  return (
    <section className="page">
      <p className="eyebrow">Herramienta</p>
      <h1>Afinador — próximamente</h1>
      <button type="button" onClick={requestMicrophone}>Solicitar permiso de micrófono</button>
    </section>
  );
}
