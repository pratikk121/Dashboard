import type {Metadata} from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css'; // Global styles

export const metadata: Metadata = {
  title: 'Wildfire Operations Center (EOC)',
  description: 'Cloud-tier IoT wildfire monitoring platform with multi-tenant edge node fleet management, real-time LoRa telemetry ingestion, and operator incident dispatch.',
  openGraph: {
    title: 'Wildfire Operations Center (EOC)',
    description: 'Cloud-tier IoT wildfire monitoring platform with multi-tenant edge node fleet management, real-time LoRa telemetry ingestion, and operator incident dispatch.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Wildfire Operations Center (EOC)',
    description: 'Cloud-tier IoT wildfire monitoring platform with multi-tenant edge node fleet management, real-time LoRa telemetry ingestion, and operator incident dispatch.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" className="dark" data-theme="dark">
      <body className="bg-slate-100 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
