import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "单位业务资料平台",
  description: "单位内部业务资料共享与检索平台",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
