import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Nova Star Academy I-14 | Academic Portal", description: "Check results, connect with the academy and manage academic records.", manifest: "/manifest.webmanifest", applicationName: "Nova Star", appleWebApp: {capable:true,title:"Nova Star",statusBarStyle:"default"}, icons: {icon: [{url:"/app-icons/nova-192.png",sizes:"192x192",type:"image/png"}],apple:[{url:"/app-icons/apple-touch-icon.png",sizes:"180x180",type:"image/png"}]} };
export const viewport: Viewport = {themeColor:"#0b1e42",width:"device-width",initialScale:1};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="en"><body>{children}</body></html>}
