import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "मार्ग: ऐसा अस्पताल खोजें जहाँ इलाज हो सके", template: "%s | मार्ग" },
  manifest: "/hi/manifest.webmanifest",
  appleWebApp: { capable: true, title: "मार्ग", statusBarStyle: "default" },
  description: "बताएँ कौन सा इलाज चाहिए और कहाँ। मार्ग दिखाता है कि अस्पताल कितनी दूर है और उसका रिकॉर्ड क्या कहता है।",
};

export default function HindiLayout({ children }: { children: React.ReactNode }) {
  return <div lang="hi" className="contents">{children}</div>;
}
