import type {Metadata} from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css'; // Global styles

export const metadata: Metadata = {
  title: 'Wildfire Command Center',
  description: 'Cloud-tier IoT wildfire monitoring platform with multi-tenant edge node fleet management, real-time LoRa telemetry ingestion, and operator incident dispatch.',
  openGraph: {
    title: 'Wildfire Command Center',
    description: 'Cloud-tier IoT wildfire monitoring platform with multi-tenant edge node fleet management, real-time LoRa telemetry ingestion, and operator incident dispatch.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Wildfire Command Center',
    description: 'Cloud-tier IoT wildfire monitoring platform with multi-tenant edge node fleet management, real-time LoRa telemetry ingestion, and operator incident dispatch.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
