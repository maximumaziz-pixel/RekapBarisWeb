export default function JuriAssessmentLoading() {
  return <section className="participant-page juri-dashboard juri-assessment-page" aria-busy="true">
    <div className="juri-assessment-heading">
      <div><span className="participant-eyebrow">PENILAIAN</span><h1>Memuat penugasan...</h1></div>
    </div>
    <p className="juri-dashboard-status" role="status" aria-live="polite">Mengambil data penugasan dari server.</p>
  </section>;
}
