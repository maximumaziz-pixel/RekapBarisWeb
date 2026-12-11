import { ArrowLeft } from "lucide-react";

export function LegalPage({ eyebrow, title, intro, sections, onBack }) {
  return (
    <article className="legal-page">
      <div className="section-wrap legal-inner">
        <button className="text-link legal-back" type="button" onClick={onBack}><ArrowLeft size={15} /> Kembali ke beranda</button>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        <p className="legal-intro">{intro}</p>
        <p className="legal-updated">Terakhir diperbarui: 11 Desember 2026</p>
        <div className="legal-body">
          {sections.map((section) => (
            <section key={section.heading} className="legal-block">
              <h2>{section.heading}</h2>
              {(Array.isArray(section.body) ? section.body : [section.body]).map((paragraph, index) => (
                <p key={`${section.heading}-${index}`}>{paragraph}</p>
              ))}
              {Array.isArray(section.list) && section.list.length > 0 && (
                <ul className="legal-list">
                  {section.list.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}

export default LegalPage;
