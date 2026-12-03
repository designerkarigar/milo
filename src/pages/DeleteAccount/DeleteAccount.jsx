import React, { useState } from "react";
import { Link } from "react-router-dom";
import { DeleteAccountStyled } from "./styledComponent";
import NewNavbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { SEO } from "../../components/SEO";
import { useAuth } from "../../contexts/AuthContext";

const DELETION_EMAIL = "admin@milo.social";
const DELETION_SUBJECT = "Milo Social Account Deletion Request";
const DELETION_BODY = `Hello Milo Social Team,

I would like to request permanent deletion of my Milo Social account and associated personal information.

Registered email address:

Registered mobile number:

I confirm that I am requesting deletion of my own account.

Please let me know if additional account ownership verification is required.

Thank you.`;

const mailtoHref = `mailto:${DELETION_EMAIL}?subject=${encodeURIComponent(
  DELETION_SUBJECT
)}&body=${encodeURIComponent(DELETION_BODY)}`;

export const DeleteAccount = () => {
  const { currentUser } = useAuth();
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(DELETION_EMAIL);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = DELETION_EMAIL;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "absolute";
        textarea.style.left = "-9999px";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch (_) {
      setCopied(false);
      window.prompt("Copy this email address:", DELETION_EMAIL);
    }
  };

  return (
    <>
      <SEO
        title="Delete Your Milo Social Account | Account & Data Deletion"
        description="Request permanent deletion of your Milo Social account and associated personal data by emailing admin@milo.social. Public instructions for Facebook Login and store reviewers."
        keywords="delete Milo Social account, account deletion, Facebook data deletion, pet app delete account India"
        url="https://milo.social/delete-account"
      />
      <DeleteAccountStyled>
        <div className="delete-nav-con">
          <NewNavbar />
        </div>
        <div className="delete-content">
          <span className="delete-eyebrow">Account &amp; data</span>
          <h1>Delete Your Milo Social Account</h1>

          <div className="intro-card">
            <p>
              At Milo Social, we respect your privacy and your right to control
              your personal information.
            </p>
            <p>
              If you wish to permanently delete your Milo Social account and
              associated personal data, you can submit a request to our team.
            </p>
          </div>

          {currentUser ? (
            // Signed-in users can delete instantly on /profile (DeleteAccountSection); the email route below stays
            // for everyone else (Facebook Login / store reviewers, people who can't sign in).
            <div className="info-card">
              <h2>You're signed in — delete it now</h2>
              <p>
                You can permanently delete your account and data yourself, right away: open your profile and use
                “Delete my account” at the bottom of the page.
              </p>
              <div className="button-row">
                <Link className="primary-btn" to="/profile">
                  Go to my profile
                </Link>
              </div>
            </div>
          ) : null}

          <div className="action-card">
            <h2>How to request account deletion</h2>
            <ol className="steps-list">
              <li>
                Send an email to{" "}
                <a href={`mailto:${DELETION_EMAIL}`}>{DELETION_EMAIL}</a>.
              </li>
              <li>
                Use the subject “Milo Social Account Deletion Request”.
              </li>
              <li>
                Include the email address or mobile number associated with your
                Milo Social account.
              </li>
              <li>
                Clearly confirm that you wish to request permanent account
                deletion.
              </li>
            </ol>
            <p>
              Our team will review your request and may contact you to verify
              account ownership before processing it.
            </p>
            <p className="muted">
              Please do not include passwords, OTPs or other authentication
              credentials in your email.
            </p>

            <div className="button-row">
              <a className="primary-btn" href={mailtoHref}>
                Request Account Deletion
              </a>
              <button
                type="button"
                className="secondary-btn"
                onClick={handleCopyEmail}
              >
                {copied ? "Email Copied" : "Copy Email Address"}
              </button>
            </div>
            <p className="muted" style={{ marginTop: 14 }}>
              Email:{" "}
              <a href={`mailto:${DELETION_EMAIL}`}>{DELETION_EMAIL}</a>
              . Opening your email client does not confirm that a request has
              been submitted or completed.
            </p>
          </div>

          <div className="info-card">
            <h2>What happens after submitting a request?</h2>
            <p>
              Once your request has been received, our team will review the
              account information and contact you if any additional verification
              is required.
            </p>
            <p>
              You will be informed of the progress and completion of your
              account deletion request.
            </p>
            <p className="muted">
              Account deletion is handled manually and is subject to
              verification and applicable legal retention requirements.
            </p>
          </div>

          <div className="info-grid">
            <div className="info-card">
              <h2>Information associated with your account</h2>
              <p>
                Your deletion request may cover personal account information,
                associated pet profiles, uploaded content, preferences and other
                personal information held by Milo Social.
              </p>
              <p className="muted">
                Some records may need to be retained where required or otherwise
                lawfully justified for purposes such as financial obligations,
                regulatory compliance, security or dispute resolution.
              </p>
            </div>

            <div className="info-card">
              <h2>Facebook Login users</h2>
              <p>
                If you registered with Milo Social using Facebook Login, you can
                use the same email-based process to request deletion of your Milo
                Social account and associated personal information received
                through Facebook Login.
              </p>
              <p className="muted">
                Removing Milo Social from your connected Facebook applications
                does not automatically delete your Milo Social account or
                previously collected account information.
              </p>
            </div>
          </div>

          <div className="info-card">
            <h2>Important information</h2>
            <ul>
              <li>Uninstalling the mobile application does not delete your account.</li>
              <li>Signing out does not delete your account.</li>
              <li>
                Submitting a deletion request does not mean that deletion has
                already been completed.
              </li>
              <li>
                Permanent account deletion cannot be reversed once completed.
              </li>
            </ul>
          </div>

          <div className="info-card">
            <h2>Contact us</h2>
            <div className="contact-block">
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
                <a href={`mailto:${DELETION_EMAIL}`}>{DELETION_EMAIL}</a>
              </p>
              <p>
                Privacy Policy:{" "}
                <Link to="/privacy-policy">
                  https://milo.social/privacy-policy
                </Link>
              </p>
            </div>
          </div>
        </div>
      </DeleteAccountStyled>
      <Footer />
    </>
  );
};

export default DeleteAccount;
