import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { JetBrains_Mono } from 'next/font/google';
import '../styles/globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrains = JetBrains_Mono({ subsets: ['latin'], variable: '--font-jetbrains' });

export const metadata: Metadata = {
  title: 'BotForge — Discord Bot Hosting',
  description: 'Deploy, manage, and scale your Discord bots with zero DevOps. One-click deploy, auto-restart, real-time logs.',
  metadataBase: new URL('https://botforge.io'),
  openGraph: {
    title: 'BotForge — Discord Bot Hosting',
    description: 'The easiest way to host your Discord bot.',
    images: ['/og.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`}>
      <body>{children}</body>
    </html>
  );
}
