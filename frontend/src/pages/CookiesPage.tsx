import { Page } from "../components/Page";

const cookies = [
  {
    name: "mcs_session",
    purpose: "Keeps you signed in. It can't be read by scripts on the page.",
    expires: "After 30 minutes without activity, and always within 8 hours of signing in",
  },
  {
    name: "mcs_antiforgery",
    purpose: "Protects your requests from being sent by another website (cross-site request forgery).",
    expires: "When you close your browser",
  },
  {
    name: "XSRF-TOKEN",
    purpose: "Works with mcs_antiforgery. The service reads it and sends it back with each change you make.",
    expires: "When you close your browser",
  },
];

/**
 * Cookies used by the service. All are strictly necessary, so under PECR (regulation 6) no consent
 * banner is needed, but people must still be told what is stored and why.
 */
export function CookiesPage() {
  return (
    <Page title="Cookies">
      <p>Cookies are small files saved on your computer when you use a website.</p>
      <p>
        MPFT Clinic Space only uses cookies that are needed to make it work and keep it secure. We do not use cookies to
        track you, measure use of the service or show adverts, so we do not ask for your consent.
      </p>

      <h2 className="nhs-heading-l mt-10">Cookies we use</h2>
      <p>
        On HTTPS connections, the session and anti-forgery cookie names begin with "__Host-". Browsers then refuse those
        cookies from any other site or from an insecure connection.
      </p>
      <table className="mb-10 w-full border-collapse text-left">
        <caption className="nhs-heading-s text-left">Strictly necessary cookies</caption>
        <thead>
          <tr className="border-b-2 border-nhs-mid-grey">
            <th scope="col" className="py-3 pr-4">Name</th>
            <th scope="col" className="py-3 pr-4">Purpose</th>
            <th scope="col" className="py-3">Expires</th>
          </tr>
        </thead>
        <tbody>
          {cookies.map((cookie) => (
            <tr key={cookie.name} className="border-b border-nhs-mid-grey align-top">
              <td className="py-3 pr-4 font-bold break-all">{cookie.name}</td>
              <td className="py-3 pr-4">{cookie.purpose}</td>
              <td className="py-3">{cookie.expires}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="nhs-heading-l">Other information we store on your device</h2>
      <p className="mb-10">
        None. A request you are filling in is kept in the page's memory only, and is gone when you close or reload the
        page.
      </p>
    </Page>
  );
}
