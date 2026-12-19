import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  BarChart3,
  Bell,
  Bookmark,
  Calendar,
  Clock,
  Film,
  Flag,
  Gamepad2,
  Globe,
  HeartHandshake,
  HelpCircle,
  Home,
  Lock,
  LogOut,
  Megaphone,
  MessageCircle,
  Moon,
  Newspaper,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  Tv,
  Users,
  UsersRound,
} from 'lucide-react';
import { useFeatureFlags } from '../featureFlags';
import { UserProfile } from '../types';
import { UserAvatar, UserBadges } from './SharedUI';

interface MenuEntry {
  to: string;
  title: string;
  desc: string;
  icon: React.ReactNode;
  group: string;
  adminOnly?: boolean;
}

export function MenuHubView({
  currentUser,
  isAdmin,
  isDark,
  onToggleDarkMode,
  onLogout,
}: {
  currentUser: UserProfile;
  isAdmin: boolean;
  isDark: boolean;
  onToggleDarkMode: () => void;
  onLogout: () => void;
}) {
  const { features } = useFeatureFlags();
  const [query, setQuery] = useState('');

  const flagByRoute = useMemo(() => {
    const map = new Map<string, { name: string; status: string; visibility: string }>();
    features.forEach((f) => {
      if (f.route) {
        map.set(f.route, { name: f.name, status: f.status, visibility: f.visibility });
      }
    });
    return map;
  }, [features]);

  const entries: (MenuEntry & { comingSoon?: boolean })[] = useMemo(
    () => [
      // Social
      { to: '/', title: 'Home Feed', desc: 'Friends, Pages & Groups posts', icon: <Home className="w-5 h-5 text-[#0866FF]" />, group: 'Social' },
      { to: '/feeds', title: 'Feeds', desc: 'Most Recent, Favorites, Friends, Groups, Pages', icon: <Newspaper className="w-5 h-5 text-sky-600" />, group: 'Social' },
      { to: '/friends', title: 'Friends', desc: 'Requests, Suggestions, All Friends, Birthdays', icon: <Users className="w-5 h-5 text-blue-600" />, group: 'Social' },
      { to: '/chat', title: 'Messenger', desc: 'Chats, Media, Emoji, Block & Requests', icon: <MessageCircle className="w-5 h-5 text-indigo-500" />, group: 'Social' },
      { to: '/notifications', title: 'Notifications', desc: 'All alerts, replies, likes & invites', icon: <Bell className="w-5 h-5 text-rose-500" />, group: 'Social' },

      // Video & Entertainment
      { to: '/shorts', title: 'Reels / Shorts', desc: 'Short vertical videos & creators', icon: <Film className="w-5 h-5 text-rose-500" />, group: 'Entertainment & Video' },
      { to: '/watch', title: 'Watch / Video', desc: 'Videos, Live, Shows, Saved & Quality', icon: <Tv className="w-5 h-5 text-pink-600" />, group: 'Entertainment & Video' },
      { to: '/gaming', title: 'Gaming', desc: 'Gaming clips, Live & Gaming Groups', icon: <Gamepad2 className="w-5 h-5 text-emerald-600" />, group: 'Entertainment & Video' },

      // Community & Events
      { to: '/groups', title: 'Groups', desc: 'Public/Private communities & roles', icon: <UsersRound className="w-5 h-5 text-teal-600" />, group: 'Community & Events' },
      { to: '/events', title: 'Events', desc: 'Public/Private/Online, RSVP & Birthdays', icon: <Calendar className="w-5 h-5 text-amber-600" />, group: 'Community & Events' },
      { to: '/fundraisers', title: 'Fundraisers & Social Good', desc: 'Crisis Response, Blood Donations & Climate', icon: <HeartHandshake className="w-5 h-5 text-rose-600" />, group: 'Community & Events' },
      { to: '/memories', title: 'Memories', desc: 'On This Day & past moments', icon: <Clock className="w-5 h-5 text-indigo-600" />, group: 'Community & Events' },
      { to: '/saved', title: 'Saved', desc: 'Bookmarked posts, videos & items', icon: <Bookmark className="w-5 h-5 text-violet-600" />, group: 'Community & Events' },

      // Creator & Business
      { to: '/pages', title: 'Pages', desc: 'Business & creator pages, roles & posts', icon: <Flag className="w-5 h-5 text-amber-600" />, group: 'Creator & Business' },
      { to: '/creator', title: 'Creator Dashboard', desc: 'Insights, Monetization & Payouts', icon: <BarChart3 className="w-5 h-5 text-blue-600" />, group: 'Creator & Business' },
      { to: '/creator', title: 'Verified Badge', desc: 'Creator, Short Creator & Gaming badges', icon: <BadgeCheck className="w-5 h-5 text-violet-600" />, group: 'Creator & Business' },
      { to: '/ads', title: 'Ads Manager', desc: 'Boost posts, campaigns & wallet top-up', icon: <Megaphone className="w-5 h-5 text-orange-600" />, group: 'Creator & Business' },
      { to: '/marketplace', title: 'Marketplace', desc: 'Buy, sell, categories & seller chat', icon: <ShoppingBag className="w-5 h-5 text-emerald-600" />, group: 'Creator & Business' },

      // Settings, Privacy & Security
      { to: '/settings', title: 'Settings & Privacy', desc: 'Accounts, 2FA, Blocking, Media & Alerts', icon: <Settings className="w-5 h-5 text-slate-600 dark:text-slate-300" />, group: 'Settings & Safety' },
      { to: '/settings', title: 'Security & Privacy Checkup', desc: 'Password, login alerts & profile lock', icon: <Lock className="w-5 h-5 text-indigo-600" />, group: 'Settings & Safety' },
      { to: '/settings/language', title: 'Language & Region', desc: 'English, Bengali & global languages', icon: <Globe className="w-5 h-5 text-emerald-600" />, group: 'Settings & Safety' },
      { to: '/help', title: 'Help & Support', desc: 'FAQs, report a problem & inbox', icon: <HelpCircle className="w-5 h-5 text-cyan-600" />, group: 'Settings & Safety' },
      { to: '/admin', title: 'Admin Panel', desc: 'Manage users, badges, ads & reports', icon: <Shield className="w-5 h-5 text-rose-600" />, group: 'Settings & Safety', adminOnly: true },
    ],
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .map((item) => {
        const flag = item.to !== '/admin' ? flagByRoute.get(item.to) : undefined;
        return {
          ...item,
          title: flag?.name && item.title !== 'Verified Badge' && item.title !== 'Security & Privacy Checkup' ? flag.name : item.title,
          comingSoon: flag?.status === 'coming_soon',
          _hidden:
            Boolean(flag) &&
            (flag?.status === 'disabled' ||
              flag?.status === 'hidden' ||
              (flag?.visibility === 'admin' && !isAdmin) ||
              (flag?.visibility === 'verified' && !currentUser.isVerified && !isAdmin)),
        };
      })
      .filter((item) => {
        if (item.adminOnly && !isAdmin) return false;
        if (item._hidden) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.desc.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
        );
      });
  }, [entries, flagByRoute, isAdmin, currentUser.isVerified, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, MenuEntry[]>();
    filtered.forEach((item) => {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className="space-y-4">
      {/* Profile card */}
      <Link
        to="/profile"
        className="w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-3 text-left shadow-xs hover:border-[#0866FF]/40 transition-colors"
      >
        <UserAvatar
          src={currentUser.photoURL}
          name={currentUser.displayName}
          size={50}
          isOnline={currentUser.isOnline}
        />
        <div className="min-w-0 flex-1">
          <div className="text-base font-bold flex items-center gap-1.5">
            <span className="truncate">{currentUser.displayName}</span>
            <UserBadges user={currentUser} size={15} />
          </div>
          <div className="text-xs text-slate-500">View profile, About, Photos, Videos & Activity</div>
        </div>
      </Link>

      {/* Search All Features */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3 flex items-center gap-2.5">
        <Search className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search all features (Watch, Events, Reels, Fundraisers, Gaming, Settings...)"
          className="w-full bg-transparent text-sm outline-none text-slate-900 dark:text-white"
        />
      </div>

      {/* Categorized Feature Directory */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          No matching features found.
        </div>
      ) : (
        grouped.map(([groupName, items]) => (
          <section key={groupName} className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
              {groupName}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {items.map((item) => (
                <Link
                  key={`${item.group}-${item.title}`}
                  to={item.to}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 flex items-start gap-3 hover:border-[#0866FF]/45 transition-colors text-left"
                >
                  <div className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug flex flex-wrap items-center gap-1.5">
                      <span>{item.title}</span>
                      {'comingSoon' in item && Boolean(item.comingSoon) && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-extrabold uppercase">
                          Soon
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                      {item.desc}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))
      )}

      {/* Quick Theme & Logout */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onToggleDarkMode}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 flex items-center justify-center gap-2 text-sm font-bold hover:border-[#0866FF]/40 cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
          <span>{isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3.5 flex items-center justify-center gap-2 text-sm font-bold text-rose-600 dark:text-rose-300 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );
}
