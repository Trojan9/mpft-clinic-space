import { Link } from "react-router";
import { Page } from "../components/Page";

/**
 * Accessibility statement, following the GOV.UK sample statement that the Public Sector Bodies
 * (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018 require.
 * Contact details are placeholders: this is a technical exercise build, not a live Trust service.
 */
export function AccessibilityStatementPage() {
  return (
    <Page title="Accessibility statement for MPFT Clinic Space">
      <p>
        This statement applies to MPFT Clinic Space, the service Trust staff use to request clinical space and that
        administrators use to review those requests.
      </p>
      <p>We want as many people as possible to be able to use this service. For example, you should be able to:</p>
      <ul className="mb-6 list-disc pl-6">
        <li>change colours, contrast levels and fonts using your browser or device settings</li>
        <li>zoom in up to 400% without the text spilling off the screen</li>
        <li>use the whole service with a keyboard only</li>
        <li>use the service with speech recognition software</li>
        <li>use the service with a screen reader, such as JAWS, NVDA or VoiceOver</li>
        <li>get a warning before you're signed out for inactivity, and choose to stay signed in</li>
      </ul>

      <h2 className="nhs-heading-l mt-10">How accessible this service is</h2>
      <p>We know some parts of this service have not yet been fully tested:</p>
      <ul className="mb-6 list-disc pl-6">
        <li>it has been checked with automated tools, but not yet tested by disabled users or by an accessibility specialist</li>
        <li>it has not yet been tested with every screen reader and browser combination</li>
      </ul>

      <h2 className="nhs-heading-l mt-10">Feedback and contact information</h2>
      <p>
        If you find a problem or need information in a different format, contact the Trust's digital team. In live use, this
        page would give their email address and phone number, and say how long they take to reply.
      </p>

      <h2 className="nhs-heading-l mt-10">Enforcement procedure</h2>
      <p>
        The Equality and Human Rights Commission (EHRC) is responsible for enforcing the accessibility regulations. If
        you're not happy with how we respond to your complaint, contact the Equality Advisory and Support Service (EASS).
      </p>

      <h2 className="nhs-heading-l mt-10">Technical information about this service's accessibility</h2>
      <p>
        We're committed to making this service accessible, in line with the Public Sector Bodies (Websites and Mobile
        Applications) (No. 2) Accessibility Regulations 2018.
      </p>

      <h3 className="nhs-heading-m">Compliance status</h3>
      <p>
        This service is designed to meet the Web Content Accessibility Guidelines (WCAG) version 2.2 AA standard. Until a
        full audit has been done, we describe it as partially compliant.
      </p>

      <h2 className="nhs-heading-l mt-10">How we tested this service</h2>
      <p>Every change is checked automatically before release:</p>
      <ul className="mb-6 list-disc pl-6">
        <li>axe accessibility checks on each screen, in component tests and in a real browser, including colour contrast</li>
        <li>keyboard tests, including the skip link</li>
        <li>accessibility linting of the code</li>
      </ul>

      <h2 className="nhs-heading-l mt-10">What we're doing to improve accessibility</h2>
      <p>
        Before going live we plan a manual audit, including testing with NVDA, JAWS and VoiceOver, at 400% zoom and in
        Windows high-contrast mode, and with disabled staff.
      </p>

      <h2 className="nhs-heading-l mt-10">Preparation of this statement</h2>
      <p>This statement was prepared on 29 November 2026. It will be reviewed after the audit.</p>
      <p className="mb-10">
        Read about the <Link to="/cookies">cookies this service uses</Link>.
      </p>
    </Page>
  );
}
