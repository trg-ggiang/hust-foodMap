"use client";

import { MapTrifold, Heart, CalendarBlank, GearSix, SignIn, GraduationCap } from "@phosphor-icons/react";

export type DiscoveryView = "explore" | "saved" | "plans";

export function Brand() {
  return <a href="/" className="brand" aria-label="HUST FoodMap trang chủ">
    <img src="/images/foodmap-logo.webp" alt="HUST FoodMap" width={840} height={161} />
  </a>;
}

interface NavigationProps {
  view: DiscoveryView;
  savedCount: number;
  planCount: number;
  onNavigate: (view: DiscoveryView) => void;
}
const destinations = [
  { view: "explore", label: "Khám phá", icon: MapTrifold },
  { view: "saved", label: "Đã lưu", icon: Heart },
  { view: "plans", label: "Kế hoạch", icon: CalendarBlank },
] as const;

function NavigationItems({ view, savedCount, planCount, onNavigate }: NavigationProps) {
  return destinations.map(({ view: destination, label, icon: Icon }) => {
    const count = destination === "saved" ? savedCount : destination === "plans" ? planCount : 0;
    return <button key={destination} className={view === destination ? "active" : ""} aria-pressed={view === destination} onClick={() => onNavigate(destination)}>
      <Icon size={20} /><span>{label}</span>{count > 0 ? <span className="nav-count">{count}</span> : null}
    </button>;
  });
}

export function DiscoveryHeader({ signedIn, userName, onSettings, onAccount, ...navigation }: NavigationProps & {
  signedIn: boolean; userName?:string; onSettings: () => void; onAccount: () => void;
}) {
  return <header className="app-header">
    <Brand />
    <nav className="main-nav" aria-label="Điều hướng chính"><NavigationItems {...navigation} /></nav>
    <div className="header-actions">
      <span className="student-tag"><GraduationCap size={18} />Dành cho sinh viên HUST</span>
      <button className="icon-button theme-button" aria-label="Cài đặt" title="Cài đặt" onClick={onSettings}><GearSix /></button>
      <button className="account-button" onClick={onAccount}>{signedIn ? <span className="avatar">{userName?.slice(0,1).toUpperCase()}</span> : <SignIn size={18} />}<span>{signedIn ? userName?.split(' ').at(-1) : "Đăng nhập"}</span></button>
    </div>
  </header>;
}

