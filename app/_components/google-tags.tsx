import Script from "next/script";
import { GA_MEASUREMENT_ID, GOOGLE_ADS_ID, GTM_ID } from "@/_lib/site";

/**
 * Google Tag Manager + Google tag (GA4 and Google Ads). Rendered by the public site layout only, so the
 * admin never sends data to Google. GA4's enhanced measurement records client-side navigations itself.
 */
export function GoogleTags() {
  // The GA4 setting may list several measurement ids, separated by commas.
  const configs = [...(GA_MEASUREMENT_ID?.split(",") ?? []), GOOGLE_ADS_ID].filter(Boolean) as string[];
  if (!GTM_ID && !configs.length) return null;
  const init = [
    "window.dataLayer=window.dataLayer||[];",
    "function gtag(){dataLayer.push(arguments);}",
    "gtag('js',new Date());",
    ...configs.map((id) => `gtag('config',${JSON.stringify(id)});`),
    GTM_ID ? "dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});" : "",
  ].join("");
  return (
    <>
      <Script id="google-tags-init" strategy="afterInteractive">{init}</Script>
      {GTM_ID && <Script src={`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`} strategy="afterInteractive" />}
      {configs[0] && <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(configs[0])}`} strategy="afterInteractive" />}
    </>
  );
}
