import React from "react";
import { Link } from "react-router-dom";
import { TermsStyled } from "./styledComponent";
import NewNavbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { SEO } from "../../components/SEO";

const SECTIONS = [
  { id: "introduction", title: "Introduction and acceptance" },
  { id: "eligibility", title: "Eligibility and account registration" },
  { id: "services", title: "Nature of Milo Social's services" },
  { id: "pet-profiles", title: "Pet profiles and pet ownership" },
  { id: "matchmaking", title: "Pet matchmaking and social interactions" },
  { id: "community", title: "Community guidelines and acceptable use" },
  { id: "ugc", title: "User-generated content" },
  { id: "vendors", title: "Third-party vendors and pet service providers" },
  { id: "bookings", title: "Bookings, payments, cancellations and refunds" },
  { id: "veterinary", title: "Veterinary and health information" },
  { id: "marketplace", title: "Pet marketplace" },
  { id: "locations-events", title: "Pet-friendly locations, events and meetups" },
  { id: "lost-found", title: "Lost and found pets" },
  { id: "insurance", title: "Pet insurance" },
  { id: "ai-features", title: "AI-assisted features" },
  { id: "ip", title: "Intellectual property" },
  { id: "privacy", title: "Privacy and account deletion" },
  { id: "suspension", title: "Suspension and termination" },
  { id: "liability", title: "Service availability and limitation of liability" },
  { id: "changes", title: "Changes to these Terms" },
  { id: "governing-law", title: "Governing law and dispute resolution" },
  { id: "contact", title: "Contact and grievance redressal" },
];

export const Terms = () => {
  return (
    <>
      <SEO
        title="Terms and Conditions | Milo Social"
        description="Terms and Conditions for Milo Social, operated by Milo Social Private Limited. Learn about account use, pet services, community rules and account deletion."
        keywords="Milo Social terms, terms and conditions, pet social network India, account deletion, Milo Social Private Limited"
        url="https://milo.social/terms-and-conditions"
      />
      <TermsStyled>
        <div className="terms-nav-con">
          <NewNavbar />
        </div>
        <div className="terms-content">
          <span className="terms-eyebrow">Legal</span>
          <h1>Terms and Conditions</h1>
          <p className="terms-meta">
            Effective date: 30 November 2026 · Version 1.1 · Operated by Milo
            Social Private Limited
          </p>

          <div className="terms-intro">
            <p>
              Welcome to Milo Social, a platform operated by Milo Social Private
              Limited. These Terms and Conditions govern your access to and use
              of the Milo Social website at{" "}
              <a href="https://milo.social">https://milo.social</a>, our mobile
              applications and related services.
            </p>
            <p>
              By creating an account or using our services, you agree to these
              Terms and our{" "}
              <Link to="/privacy-policy">Privacy Policy</Link>. If you do not
              agree, please discontinue your use of the platform.
            </p>
          </div>

          <nav className="terms-toc" aria-label="Table of contents">
            <h2>Contents</h2>
            <ol>
              {SECTIONS.map((section, index) => (
                <li key={section.id}>
                  <a href={`#${section.id}`}>
                    {index + 1}. {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <section id="introduction">
            <h2>1. Introduction and acceptance</h2>
            <p>
              These Terms form a binding agreement between you and Milo Social
              Private Limited (“Milo Social”, “we”, “us” or “our”) regarding your
              use of the Milo Social platform. Additional product-specific
              notices may apply to particular features and will be presented
              where relevant.
            </p>
            <p>
              References to “services” include features that are available on
              the website, in the Milo Social mobile applications, or both, as
              offered from time to time in your region.
            </p>
          </section>

          <section id="eligibility">
            <h2>2. Eligibility and account registration</h2>
            <p>
              You must be legally capable of entering into a binding contract
              under applicable Indian law to create an account and use features
              that require registration.
            </p>
            <p>
              Milo Social does not knowingly collect personal information from
              children under the age of 13. If a parent or legal guardian
              believes that a child has provided personal information to Milo
              Social without appropriate authorization, they may contact{" "}
              <a href="mailto:admin@milo.social">admin@milo.social</a> so that we
              can investigate and take appropriate action.
            </p>
            <p>
              You are responsible for providing accurate registration
              information, maintaining the confidentiality of your account
              credentials and notifying Milo Social of suspected unauthorised
              account access. You must not impersonate another person, create
              fraudulent identities or intentionally submit misleading pet or
              business information.
            </p>
            <p>
              Account registration may be completed using supported methods such
              as email and password, phone number verification, Google Login or
              Facebook Login, as made available in the application or website.
            </p>
          </section>

          <section id="services">
            <h2>3. Nature of Milo Social's services</h2>
            <p>
              Milo Social is a pet social networking, pet care and pet services
              discovery platform. Depending on availability in your area, the
              platform may help pet parents:
            </p>
            <ul>
              <li>create and manage pet profiles;</li>
              <li>discover nearby pet parents and potential pet companions;</li>
              <li>participate in community interactions and messaging;</li>
              <li>upload photographs and related media;</li>
              <li>publish and respond to lost and found pet reports;</li>
              <li>
                discover veterinarians, creches, daycare and other pet service
                providers;
              </li>
              <li>explore events, blogs and community content;</li>
              <li>browse marketplace listings for pet-related products;</li>
              <li>
                use AI-assisted tools that support pet information or image
                recognition features; and
              </li>
              <li>book supported services where booking is enabled.</li>
            </ul>
            <p>
              Certain services may be provided directly by Milo Social, while
              others are offered by independent third parties. Milo Social's
              responsibilities depend on its actual role in each transaction and
              applicable law.
            </p>
          </section>

          <section id="pet-profiles">
            <h2>4. Pet profiles and pet ownership</h2>
            <p>
              Users must provide accurate information about their pets,
              including relevant health, behavioural and ownership details where
              requested. Users remain responsible for the supervision, welfare,
              health, vaccination status and lawful ownership of their pets.
            </p>
            <p>
              Milo Social does not guarantee the accuracy of information
              submitted by other users and does not transfer ownership of any
              animal through the platform.
            </p>
          </section>

          <section id="matchmaking">
            <h2>5. Pet matchmaking and social interactions</h2>
            <p>
              Milo Social may suggest pet profiles using available information,
              preferences, location and compatibility criteria. A suggested
              match does not constitute a guarantee of compatibility, health,
              temperament or safety.
            </p>
            <p>
              Pet owners should independently assess potential interactions,
              supervise meetings and take appropriate veterinary and safety
              precautions. Users must comply with applicable animal welfare laws
              and must not use the platform to facilitate animal cruelty,
              illegal breeding, trafficking or exploitation.
            </p>
          </section>

          <section id="community">
            <h2>6. Community guidelines and acceptable use</h2>
            <p>Users must not:</p>
            <ul>
              <li>harass, threaten or abuse other users;</li>
              <li>
                publish unlawful, fraudulent, misleading or discriminatory
                content;
              </li>
              <li>promote animal cruelty or illegal animal trading;</li>
              <li>impersonate another individual or business;</li>
              <li>
                upload content that infringes another person's intellectual
                property or privacy rights;
              </li>
              <li>
                send spam, fraudulent messages or unauthorised advertisements;
              </li>
              <li>misuse lost and found listings; or</li>
              <li>
                attempt to interfere with the normal operation or security of
                the platform.
              </li>
            </ul>
            <p>
              Milo Social may investigate reports, restrict inappropriate
              content and suspend accounts where justified, subject to
              applicable legal requirements.
            </p>
          </section>

          <section id="ugc">
            <h2>7. User-generated content</h2>
            <p>
              Users retain ownership of their original content. By uploading pet
              photographs, descriptions, reviews, messages or other content,
              users grant Milo Social a limited, non-exclusive licence to host,
              process, display and distribute that content as necessary to
              provide the relevant platform functionality.
            </p>
            <p>
              Private content must not be treated as publicly shareable merely
              because it has been uploaded. Users must ensure they have the
              necessary rights and permissions to upload content.
            </p>
            <p>
              Account deletion and content retention are handled in accordance
              with the{" "}
              <Link to="/privacy-policy">Privacy Policy</Link> and applicable
              legal obligations.
            </p>
          </section>

          <section id="vendors">
            <h2>8. Third-party vendors and pet service providers</h2>
            <p>
              Milo Social may enable users to discover and interact with
              independent veterinarians, groomers, boarding facilities, daycare
              providers, trainers, retailers, NGOs, activists and other
              businesses.
            </p>
            <p>
              Service providers are responsible for their own qualifications,
              licences, products, service delivery and representations. Users
              should verify the suitability of a provider before proceeding with
              a service. Milo Social remains responsible for obligations that
              apply to it as a platform, intermediary or direct service provider
              under applicable law.
            </p>
          </section>

          <section id="bookings">
            <h2>9. Bookings, payments, cancellations and refunds</h2>
            <p>
              Where bookings are supported on the platform, relevant service
              details and any disclosed charges or conditions should be reviewed
              carefully before confirmation.
            </p>
            <p>
              Where payments are collected, they may be processed through
              authorised third-party payment providers. Cancellation, refund and
              rescheduling terms depend on the relevant service, provider and
              conditions disclosed during booking.
            </p>
            <p>
              Nothing in these Terms limits statutory consumer rights or legally
              available remedies under the Consumer Protection Act, 2019 or
              other applicable law.
            </p>
          </section>

          <section id="veterinary">
            <h2>10. Veterinary and health information</h2>
            <p>
              General pet care information, automated recommendations and
              platform content are intended for informational purposes and
              should not replace professional veterinary advice, diagnosis or
              treatment.
            </p>
            <p>
              For medical emergencies or concerns about an animal's health,
              users should contact a qualified veterinarian. Veterinary
              consultations and appointments, where available, are delivered by
              the relevant veterinary professional or service provider.
            </p>
          </section>

          <section id="marketplace">
            <h2>11. Pet marketplace</h2>
            <p>
              Marketplace listings must comply with applicable laws and Milo
              Social's community and marketplace requirements. Sellers are
              responsible for providing accurate product information and
              fulfilling applicable product, delivery and warranty obligations.
            </p>
            <p>
              The platform must not be used for unlawful products, prohibited
              animal transactions or misleading listings. Users retain all
              applicable consumer protection rights.
            </p>
          </section>

          <section id="locations-events">
            <h2>12. Pet-friendly locations, events and meetups</h2>
            <p>
              Information about pet-friendly venues, public locations and events
              may be supplied by businesses, users or external sources. Opening
              hours, restrictions, prices, availability and pet access policies
              may change.
            </p>
            <p>
              Users should confirm relevant details with the venue or organiser
              before visiting. Users remain responsible for supervising their
              pets and complying with venue requirements.
            </p>
          </section>

          <section id="lost-found">
            <h2>13. Lost and found pets</h2>
            <p>
              Milo Social may provide tools for publishing missing pet reports,
              sightings and related community information. Users must ensure
              that reports are genuine and must avoid unnecessarily sharing
              sensitive personal information.
            </p>
            <p>
              Milo Social cannot guarantee the recovery of a missing animal or
              the accuracy of every submitted sighting.
            </p>
          </section>

          <section id="insurance">
            <h2>14. Pet insurance</h2>
            <p>
              Any insurance-related assistance or referrals offered by Milo
              Social are facilitated offline through relevant third-party
              insurance providers or authorized intermediaries. Insurance
              services are subject to the terms, eligibility requirements and
              policies of the respective insurance provider.
            </p>
            <p>
              Milo Social does not currently provide a dedicated online
              insurance purchase, underwriting, premium collection, claim
              processing or insurance document submission workflow, and does not
              act as an insurer or insurance intermediary.
            </p>
          </section>

          <section id="ai-features">
            <h2>15. AI-assisted features</h2>
            <p>
              Milo Social may use automated or AI-assisted features to support
              pet breed identification, profile creation, discovery or
              informational assistance. AI-generated outputs may be incomplete
              or inaccurate and should be independently verified where
              necessary. They are not a substitute for veterinary advice or
              professional judgement.
            </p>
          </section>

          <section id="ip">
            <h2>16. Intellectual property</h2>
            <p>
              The Milo Social brand, logos, software, designs and original
              platform content belong to Milo Social Private Limited or its
              applicable licensors. Users may use the platform for its intended
              purposes but may not reproduce, commercially distribute or misuse
              proprietary materials without permission, except as permitted by
              law.
            </p>
          </section>

          <section id="privacy">
            <h2>17. Privacy and account deletion</h2>
            <p>
              The processing of personal information is governed by the{" "}
              <Link to="/privacy-policy">Milo Social Privacy Policy</Link>.
            </p>
            <p>
              Users may request deletion of their accounts and associated
              personal information by following the instructions at{" "}
              <Link to="/delete-account">
                https://milo.social/delete-account
              </Link>
              . Account deletion requests are currently handled manually by the
              Milo Social team after email submission and account ownership
              verification.
            </p>
            <p>
              Certain information may be retained only where necessary and
              permitted or required for legitimate legal, financial, security or
              regulatory purposes.
            </p>
          </section>

          <section id="suspension">
            <h2>18. Suspension and termination</h2>
            <p>
              Milo Social may restrict or suspend access where reasonably
              necessary to address material violations of these Terms, unlawful
              conduct, fraud or risks to users, animals or the platform.
            </p>
            <p>
              Where appropriate and legally required, users will be informed of
              the basis for such action and provided with applicable grievance
              or review mechanisms. Users may discontinue use or initiate
              deletion of their accounts at any time.
            </p>
          </section>

          <section id="liability">
            <h2>19. Service availability and limitation of liability</h2>
            <p>
              Milo Social endeavours to provide reliable services but cannot
              guarantee uninterrupted availability or the accuracy of all
              third-party information.
            </p>
            <p>
              To the extent permitted by applicable law, Milo Social is not
              responsible for losses arising solely from independent third-party
              conduct, inaccurate user-generated information or circumstances
              outside its reasonable control.
            </p>
            <p>
              This clause does not exclude liability that cannot lawfully be
              excluded, including applicable statutory consumer protections under
              Indian law.
            </p>
          </section>

          <section id="changes">
            <h2>20. Changes to these Terms</h2>
            <p>
              Milo Social may update these Terms to reflect changes in
              functionality, operating practices or applicable laws. Material
              changes will be communicated appropriately, and the revised Terms
              will display their effective date and version.
            </p>
          </section>

          <section id="governing-law">
            <h2>21. Governing law and dispute resolution</h2>
            <p>
              These Terms are governed by the applicable laws of India. Users
              are encouraged to contact Milo Social in the first instance
              regarding complaints or disputes.
            </p>
            <p>
              Nothing in these Terms prevents users from accessing competent
              courts, consumer commissions, regulators or other remedies
              available under applicable law, including remedies under the
              Consumer Protection Act, 2019 and the Information Technology Act,
              2000 and rules framed thereunder, as applicable.
            </p>
          </section>

          <section id="contact">
            <h2>22. Contact and grievance redressal</h2>
            <div className="terms-contact-box">
              <p>
                <strong>Milo Social Private Limited</strong>
              </p>
              <p>
                Flat No. 87, Pocket B Lig Village,
                <br />
                Hastsal, Hastal Village,
                <br />
                New Delhi - 110059,
                <br />
                India (IN)
              </p>
              <p>
                Website:{" "}
                <a href="https://milo.social">https://milo.social</a>
              </p>
              <p>
                Email:{" "}
                <a href="mailto:admin@milo.social">admin@milo.social</a>
              </p>
              <p>
                Primary operating regions: Delhi NCR, including Noida, Delhi and
                Gurugram, India
              </p>
            </div>
            <p className="terms-note">
              Please use{" "}
              <a href="mailto:admin@milo.social">admin@milo.social</a> for
              privacy inquiries, account deletion requests, personal data
              correction requests, consumer complaints, service-related
              grievances and legal inquiries. A named grievance officer or Data
              Protection Officer designation has not been published on this page
              and remains to be formally confirmed if required.
            </p>
          </section>
        </div>
      </TermsStyled>
      <Footer />
    </>
  );
};
