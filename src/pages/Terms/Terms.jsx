import React from "react";
import { Link } from "react-router-dom";
import { TermsStyled } from "./styledComponent";
import NewNavbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { TERMS_CONTACT_EMAIL, TERMS_LAST_UPDATED, TERMS_SECTIONS } from "./termsContent";

/** /terms — Terms & Conditions (text lives in termsContent.js). */
export const Terms = () => (
  <>
    <TermsStyled>
      <div className="terms-nav-con">
        <NewNavbar />
      </div>
      <main className="terms-body">
        <h1>Terms &amp; Conditions</h1>
        <p className="terms-updated">Last updated: {TERMS_LAST_UPDATED}</p>
        <nav className="terms-toc" aria-label="Sections">
          <ol>
            {TERMS_SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#terms-${s.id}`}>{s.title.replace(/^\d+\.\s*/, "")}</a>
              </li>
            ))}
          </ol>
        </nav>
        {TERMS_SECTIONS.map((s) => (
          <section key={s.id} id={`terms-${s.id}`} aria-labelledby={`terms-${s.id}-title`}>
            <h2 id={`terms-${s.id}-title`}>{s.title}</h2>
            {(s.paragraphs || []).map((p) => (
              <p key={p}>{p}</p>
            ))}
            {s.items ? (
              <ul>
                {s.items.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            ) : null}
            {s.note ? <p>{s.note}</p> : null}
            {s.id === "privacy" ? (
              <p>
                Read the <Link to="/privacy_policy">Privacy Policy</Link>.
              </p>
            ) : null}
          </section>
        ))}
        <p className="terms-contact">
          Questions? Email <a href={`mailto:${TERMS_CONTACT_EMAIL}`}>{TERMS_CONTACT_EMAIL}</a>.
        </p>
      </main>
    </TermsStyled>
    <Footer />
  </>
);

export default Terms;
