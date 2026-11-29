import React from "react";
import { Link } from "react-router-dom";
import { StyledPrivacyPolicy } from "./styledComponent";
import NewNavbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { SEO } from "../../components/SEO";

export const PrivacyPolicy = () => {
  return (
    <>
      <SEO
        title="Privacy Policy | Milo Social"
        description="Privacy Policy for Milo Social Private Limited. Learn how Milo Social collects, uses and protects personal information on the website and mobile apps."
        keywords="Milo Social privacy policy, pet app privacy India, account deletion, personal data"
        url="https://milo.social/privacy-policy"
      />
      <StyledPrivacyPolicy>
        <div className="nav-main-con">
          <NewNavbar />
        </div>
        <div className="privacy-content">
          <span className="privacy-eyebrow">Legal</span>
          <h1>Privacy Policy</h1>
          <p className="privacy-meta">
            Effective date: 30 November 2026 · Version 2.0 · Operated by Milo
            Social Private Limited
          </p>

          <p>
            This Privacy Policy explains how Milo Social Private Limited
            (“Milo Social”, “we”, “us” or “our”) collects, uses, stores, shares
            and protects personal information when you use the Milo Social
            website at{" "}
            <a href="https://milo.social">https://milo.social</a> and the Milo
            Social mobile applications.
          </p>
          <p>
            By creating an account or using our services, you acknowledge this
            Privacy Policy. If you do not agree, please discontinue use of the
            platform.
          </p>

          <h2>1. Who we are</h2>
          <div className="privacy-contact-box">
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
              Privacy and grievance contact:{" "}
              <a href="mailto:admin@milo.social">admin@milo.social</a>
            </p>
          </div>

          <h2>2. Scope</h2>
          <p>
            This Policy applies to personal information processed in connection
            with the Milo Social website, mobile applications and related online
            services that link to this Policy. It does not cover independent
            third-party websites, apps or services that you may access through
            the platform, which are governed by their own privacy practices.
          </p>

          <h2>3. Personal information we collect</h2>
          <p>
            Depending on how you use Milo Social, we may collect the following
            categories of information:
          </p>
          <ul>
            <li>
              <strong>Account and identity information</strong>, such as name,
              email address, mobile number, profile photograph and account
              identifiers.
            </li>
            <li>
              <strong>Authentication information</strong> associated with
              supported sign-in methods, including email and password, Google
              Login, Facebook Login and mobile OTP verification through Firebase
              Authentication.
            </li>
            <li>
              <strong>Pet profile information</strong>, such as pet name, breed,
              age, sex, photographs, behavioural notes and related details you
              choose to provide.
            </li>
            <li>
              <strong>Location information</strong>, where you enable location
              access or provide location details for discovery, matchmaking,
              lost-and-found reports, service listings or nearby recommendations.
            </li>
            <li>
              <strong>Content you upload or create</strong>, including photos,
              descriptions, reviews, comments, messages, lost-and-found reports,
              sightings and marketplace or service listing content.
            </li>
            <li>
              <strong>Matchmaking and social preferences</strong>, including
              preferences, match or no-match actions and related interaction
              records.
            </li>
            <li>
              <strong>Booking and service interaction details</strong>, where
              booking or enquiry features are used.
            </li>
            <li>
              <strong>Device and technical information</strong>, such as device
              identifiers, push notification tokens, browser or app type,
              approximate network information and usage logs needed to operate
              and secure the service.
            </li>
            <li>
              <strong>Communications with us</strong>, including emails and
              support requests sent to{" "}
              <a href="mailto:admin@milo.social">admin@milo.social</a>.
            </li>
          </ul>
          <p>
            We do not operate an online pet insurance purchase, underwriting,
            premium collection, claim processing or insurance document submission
            workflow. Insurance-related assistance, if any, is handled offline
            and is not collected through a dedicated insurance transaction flow
            on the platform.
          </p>

          <h2>4. How we collect information</h2>
          <p>We collect information:</p>
          <ul>
            <li>directly from you when you register, create profiles or use features;</li>
            <li>
              from authentication providers when you choose Google Login,
              Facebook Login or mobile OTP sign-in;
            </li>
            <li>
              automatically from your device or browser when you use the website
              or app; and
            </li>
            <li>
              from communications you send to us, including account deletion or
              privacy requests.
            </li>
          </ul>

          <h2>5. How we use personal information</h2>
          <p>We use personal information to:</p>
          <ul>
            <li>create and manage accounts and pet profiles;</li>
            <li>
              provide social, matchmaking, messaging, discovery, booking,
              marketplace, lost-and-found and related platform features;
            </li>
            <li>
              support AI-assisted features such as pet image recognition or
              informational assistance where available;
            </li>
            <li>send service-related notifications and respond to support requests;</li>
            <li>maintain security, prevent fraud and investigate abuse;</li>
            <li>improve reliability, performance and user experience; and</li>
            <li>
              comply with applicable legal obligations and enforce our Terms.
            </li>
          </ul>

          <h2>6. Cookies and similar technologies</h2>
          <p>
            The website may use cookies, local storage and similar technologies
            that are necessary for authentication, session management,
            preferences and basic analytics or operational logging. We do not
            currently use third-party advertising networks or Google DoubleClick
            DART advertising cookies on the Milo Social website as described in
            older template policies.
          </p>
          <p>
            You can control cookies through your browser settings. Disabling
            certain cookies may affect login or other core functionality.
          </p>

          <h2>7. Third-party services and processors</h2>
          <p>
            We use trusted service providers to operate Milo Social. Depending on
            the feature, this may include:
          </p>
          <ul>
            <li>
              <strong>Firebase / Google</strong> for authentication, push
              notifications and related mobile or web infrastructure;
            </li>
            <li>
              <strong>Amazon Web Services (AWS)</strong> for API hosting,
              databases, storage and related backend services;
            </li>
            <li>
              <strong>Google and Meta (Facebook)</strong> where you choose those
              login providers; and
            </li>
            <li>
              other operational providers needed for email, communications,
              analytics or infrastructure, as used from time to time.
            </li>
          </ul>
          <p>
            These providers process information on our behalf or as independent
            controllers of their own login services, according to their terms and
            privacy policies. Milo Social does not control Facebook, Google or
            other independent provider accounts.
          </p>

          <h2>8. Sharing of personal information</h2>
          <p>
            We may share personal information with other users where that is
            inherent to the feature you use (for example, a public pet profile,
            marketplace listing, lost-and-found report or message you send). We
            may also share information with service providers who support our
            platform operations, or where required by law, legal process, safety
            or fraud-prevention needs.
          </p>
          <p>
            We do not sell personal information. We do not share personal
            information with advertisers for third-party ad targeting as a
            current platform practice.
          </p>

          <h2>9. Retention</h2>
          <p>
            We retain personal information for as long as needed to provide the
            services, maintain account records, resolve disputes, enforce our
            Terms and meet legal or operational requirements. Retention periods
            vary by data category. We do not publish a single fixed retention
            period for all personal data.
          </p>
          <p>
            Some records may need to be retained after an account deletion
            request where retention is required or otherwise lawfully justified,
            for example for financial, regulatory, security or dispute-resolution
            purposes.
          </p>

          <h2>10. Account deletion and data requests</h2>
          <p>
            You may request deletion of your Milo Social account and associated
            personal information by following the instructions at{" "}
            <Link to="/delete-account">https://milo.social/delete-account</Link>
            .
          </p>
          <p>
            Account deletion requests are currently handled manually by the Milo
            Social team. To submit a request, email{" "}
            <a href="mailto:admin@milo.social">admin@milo.social</a> with the
            subject “Milo Social Account Deletion Request” and include the email
            address or mobile number associated with your account. Do not include
            passwords, OTPs or other authentication credentials.
          </p>
          <p>
            We may contact you to verify account ownership before processing a
            request. Submitting a request does not mean deletion has already been
            completed. Uninstalling the mobile application or signing out does
            not delete your account.
          </p>
          <p>
            You may also contact{" "}
            <a href="mailto:admin@milo.social">admin@milo.social</a> to request
            access to or correction of personal information we hold about you,
            subject to verification and applicable law.
          </p>

          <h2>11. Children's information</h2>
          <p>
            Milo Social does not knowingly collect personal information from
            children under the age of 13. If a parent or legal guardian believes
            that a child has provided personal information to Milo Social without
            appropriate authorization, they may contact{" "}
            <a href="mailto:admin@milo.social">admin@milo.social</a> so that we
            can investigate and take appropriate action.
          </p>
          <p className="privacy-note">
            This statement reflects Milo Social’s current under-13 practice. It
            does not by itself represent compliance with every Indian child data
            protection requirement that may apply to users under 18. Additional
            age-related controls may be introduced in future where required.
          </p>

          <h2>12. Security</h2>
          <p>
            We use reasonable technical and organisational measures appropriate
            to the nature of the services, including authenticated API access and
            infrastructure controls provided by our hosting and authentication
            providers. No method of transmission or storage is completely
            secure, and we cannot guarantee absolute security.
          </p>

          <h2>13. International and cross-border processing</h2>
          <p>
            Milo Social primarily serves users in India. Personal information may
            be processed using cloud infrastructure and service providers that
            operate in India or other jurisdictions, depending on the provider.
            Where such processing occurs, we take steps consistent with our
            operational arrangements and applicable law.
          </p>

          <h2>14. Your rights and grievance redressal</h2>
          <p>
            Subject to applicable Indian law, you may request access,
            correction, deletion or other assistance regarding your personal
            information by contacting{" "}
            <a href="mailto:admin@milo.social">admin@milo.social</a>.
          </p>
          <p>
            Nothing in this Policy limits rights or remedies available under
            applicable law, including consumer protection and information
            technology laws as they apply to you.
          </p>
          <p className="privacy-note">
            A named grievance officer or Data Protection Officer designation has
            not been published on this page. Until a designated officer is
            formally confirmed, please use{" "}
            <a href="mailto:admin@milo.social">admin@milo.social</a> for privacy
            and grievance communications.
          </p>

          <h2>15. Changes to this Privacy Policy</h2>
          <p>
            We may update this Privacy Policy to reflect changes in our
            practices, features or legal requirements. The revised Policy will
            show an updated effective date and version. Material changes will be
            communicated in an appropriate manner.
          </p>

          <h2>16. Contact us</h2>
          <div className="privacy-contact-box">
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
              Email:{" "}
              <a href="mailto:admin@milo.social">admin@milo.social</a>
            </p>
            <p>
              Account deletion:{" "}
              <Link to="/delete-account">
                https://milo.social/delete-account
              </Link>
            </p>
            <p>
              Terms:{" "}
              <Link to="/terms-and-conditions">
                https://milo.social/terms-and-conditions
              </Link>
            </p>
          </div>
        </div>
      </StyledPrivacyPolicy>
      <Footer />
    </>
  );
};
