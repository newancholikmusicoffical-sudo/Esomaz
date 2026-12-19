import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
  Firestore,
} from 'firebase/firestore';
import {
  AdminRoleDefinition,
  FeatureFlag,
  MessengerControlConfig,
  NavMenuItem,
  SiteBannerConfig,
  SiteSettingsConfig,
} from './types';

export interface SeedFeatureDef {
  id: string;
  key: string;
  name: string;
  description: string;
  icon: string;
  category: string;
  route?: string;
  parentId?: string;
  status?: FeatureFlag['status'];
  visibility?: FeatureFlag['visibility'];
}

export const FEATURE_CATEGORIES: string[] = [
  'Main Navigation',
  'Post Create',
  'Stories',
  'Reels',
  'Messenger',
  'Profile',
  'Friends & Follow',
  'Groups',
  'Pages',
  'Marketplace',
  'Events',
  'Video & Live',
  'Fundraisers & Social Good',
  'Gaming',
  'Saved & Others',
  'Settings & Privacy',
  'Security & Safety',
  'Monetization',
  'Language & Region',
];

function slugKey(prefix: string, name: string): string {
  return `${prefix}_${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')}`;
}

function makeCat(
  category: string,
  prefix: string,
  icon: string,
  items: Array<[string, string, string?]>
): SeedFeatureDef[] {
  return items.map(([name, description, route]) => {
    const key = slugKey(prefix, name);
    return {
      id: key,
      key,
      name,
      description,
      icon,
      category,
      route: route || '',
      status: 'enabled',
      visibility: 'all',
    };
  });
}

export const SEED_FEATURES: SeedFeatureDef[] = [
  // 1. Main Navigation
  ...makeCat('Main Navigation', 'nav', 'LayoutGrid', [
    ['Home Feed', 'Main feed of Friends, Pages & Groups posts', '/'],
    ['Reels', 'Short vertical videos and reels player', '/shorts'],
    ['Friends', 'Friend requests, suggestions, all friends & birthdays', '/friends'],
    ['Marketplace', 'Buy and sell items locally', '/marketplace'],
    ['Watch/Video', 'Videos, Live, Shows, and Saved Videos hub', '/watch'],
    ['Notifications', 'All alerts, replies, likes & invites', '/notifications'],
    ['Menu', 'Full feature directory and shortcuts', '/menu'],
  ]),

  // 2. Post Create
  ...makeCat('Post Create', 'post', 'PlusSquare', [
    ['Text post', 'Publish plain text status updates', '/'],
    ['Photo/Video', 'Upload images or videos in posts', '/'],
    ['Album', 'Create multi-photo media albums', '/'],
    ['Feeling/Activity', 'Attach feelings or activities to posts', '/'],
    ['Check-in', 'Share location check-in on posts', '/'],
    ['Tag people', 'Tag and @mention friends in posts', '/'],
    ['GIF', 'Attach animated GIFs to posts', '/'],
    ['Sticker', 'Add expressive stickers to posts', '/'],
    ['Background text', 'Colorful gradient background text posts', '/'],
    ['Poll', 'Create interactive community polls', '/'],
    ['Live video', 'Start a live video post broadcast', '/watch'],
    ['Life event', 'Share major life milestones', '/'],
    ['Sell something', 'Publish a Marketplace listing post', '/marketplace'],
    ['Job post', 'Share job opening announcements', '/marketplace'],
    ['Audience select (Public/Friends/Only Me/Custom)', 'Control post visibility per post', '/'],
    ['Schedule post', 'Schedule posts for later publishing (Pages)', '/pages'],
    ['Boost post', 'Promote posts through Ad Center', '/ads'],
    ['Add music', 'Attach audio tracks to posts', '/'],
    ['Add to story', 'Cross-post updates into 24h Stories', '/'],
    ['Share to group/page', 'Cross-share posts into Groups or Pages', '/groups'],
  ]),

  // 3. Stories
  ...makeCat('Stories', 'story', 'Clock', [
    ['Photo/Video story', 'Upload 24-hour photo or video stories', '/'],
    ['Text story', 'Create colorful text-only stories', '/'],
    ['Music story', 'Share stories with background audio', '/'],
    ['Boomerang', 'Looping burst-style short stories', '/'],
    ['Layout', 'Multi-photo collage layout stories', '/'],
    ['Filters/Effects', 'Visual color filters and effects', '/'],
    ['Privacy', 'Control who can view your stories', '/settings'],
    ['Archive', 'Auto-archive expired stories privately', '/profile'],
    ['Highlights', 'Pin favorite stories to profile highlights', '/profile'],
    ['Reply', 'Direct reply messages to stories', '/chat'],
    ['Reaction', 'Quick emoji reactions on stories', '/'],
    ['Mute', 'Mute stories from specific accounts', '/settings'],
    ['Hide', 'Hide your story from selected users', '/settings'],
  ]),

  // 4. Reels
  ...makeCat('Reels', 'reel', 'Film', [
    ['Create', 'Upload and create vertical short reels', '/shorts'],
    ['Edit', 'Trim and edit reel clips before publishing', '/shorts'],
    ['Audio', 'Attach audio/soundtracks to reels', '/shorts'],
    ['Speed', 'Playback and recording speed controls', '/shorts'],
    ['Timer', 'Self-timer recording support', '/shorts'],
    ['Effects', 'Creative filters and visual effects', '/shorts'],
    ['Remix', 'Remix public creator reels', '/shorts'],
    ['Voiceover', 'Add voiceover narration to reels', '/shorts'],
    ['Captions', 'Show captions on reels videos', '/shorts'],
    ['Insights', 'Views, likes, and reach analytics', '/creator'],
    ['Monetization', 'Bonus program & ad revenue for reels', '/creator'],
  ]),

  // 5. Messenger
  ...makeCat('Messenger', 'msg', 'MessageCircle', [
    ['Text', 'Real-time 1-on-1 text messaging', '/chat'],
    ['Voice/Video call', 'Direct voice and video calling', '/chat'],
    ['Group chat', 'Multi-participant group conversations', '/chat'],
    ['Voice message', 'Record and send voice notes', '/chat'],
    ['File send', 'Attach photos, videos, and files', '/chat'],
    ['Reactions', 'Emoji reactions on messages', '/chat'],
    ['Reply', 'Quote and reply to specific messages', '/chat'],
    ['Forward', 'Forward messages across chats', '/chat'],
    ['Unsend', 'Delete or unsend sent messages', '/chat'],
    ['Disappearing messages', 'Auto-expiring message timer mode', '/chat'],
    ['Vanish mode', 'Ephemeral session chat mode', '/chat'],
    ['End-to-end encryption', 'Secret conversation encryption indicator', '/chat'],
    ['Themes', 'Custom chat colors and themes', '/chat'],
    ['Nicknames', 'Set custom nicknames in threads', '/chat'],
    ['Message requests', 'Separate inbox for non-friends', '/chat'],
    ['Archived chats', 'Archive conversations from main inbox', '/chat'],
    ['Active status', 'Green dot online & last seen toggle', '/settings'],
    ['Block', 'Block users from messaging you', '/settings'],
    ['Restrict', 'Silently restrict accounts in Messenger', '/settings'],
    ['Polls', 'Create quick polls in group chats', '/chat'],
    ['Location share', 'Share live or static location in chat', '/chat'],
  ]),

  // 6. Profile
  ...makeCat('Profile', 'profile', 'User', [
    ['Profile picture', 'Upload and update profile avatar', '/profile'],
    ['Cover photo', 'Upload and update profile cover banner', '/profile'],
    ['Bio', 'Short intro bio on user profile', '/profile'],
    ['About (Work/Education/Places/Contact/Family/Relationship)', 'Detailed life info section', '/profile'],
    ['Featured', 'Showcase pinned photos and posts', '/profile'],
    ['Professional Mode', 'Creator analytics & monetization mode', '/creator'],
    ['Friends/Followers', 'Live friend & follower counts', '/profile'],
    ['Photos/Videos/Albums/Reels', 'Profile media galleries', '/profile'],
    ['Check-ins', 'History of location check-ins', '/profile'],
    ['Reviews', 'Public ratings and reviews tab', '/profile'],
    ['Profile lock', 'One-click profile privacy lock', '/settings'],
    ['Activity log', 'Personal history of posts & interactions', '/settings'],
    ['View As', 'Preview profile as public visitor', '/profile'],
  ]),

  // 7. Friends & Follow
  ...makeCat('Friends & Follow', 'friends', 'Users', [
    ['Add friend', 'Send and accept friend requests', '/friends'],
    ['Unfriend', 'Remove existing friendships', '/friends'],
    ['Block', 'Block users platform-wide', '/settings'],
    ['Follow', 'One-way follow system for creators & users', '/friends'],
    ['See First', 'Prioritize favorite accounts in feed', '/feeds'],
    ['Favorites', 'Manage favorites feed list', '/feeds'],
    ['Snooze 30 days', 'Temporarily mute a user from feed', '/'],
    ['Close Friends', 'Share exclusive content with close friends', '/friends'],
    ['Acquaintances', 'Categorize less-close connections', '/friends'],
    ['Restricted list', 'Limit what restricted contacts can see', '/settings'],
    ['People You May Know', 'Smart friend suggestions list', '/friends'],
    ['Custom lists', 'Organize friends into custom lists', '/friends'],
  ]),

  // 8. Groups
  ...makeCat('Groups', 'group', 'UsersRound', [
    ['Create group', 'Start new community groups', '/groups'],
    ['Public/Private', 'Toggle group discovery and privacy', '/groups'],
    ['Join/Invite', 'Join groups and invite friends', '/groups'],
    ['Admin/Moderator roles', 'Assign admins and moderators', '/groups'],
    ['Rules', 'Set community rules for members', '/groups'],
    ['Membership questions', 'Screen incoming join requests', '/groups'],
    ['Post approval', 'Require moderator review before posting', '/groups'],
    ['Announcements', 'Pin important announcements', '/groups'],
    ['Events', 'Host events inside groups', '/events'],
    ['Rooms', 'Live audio/video group hangout rooms', '/groups'],
    ['Files', 'Share documents and files in groups', '/groups'],
    ['Insights', 'Growth and engagement stats for groups', '/groups'],
    ['Anonymous posting', 'Allow anonymous member posts', '/groups'],
    ['Subscription groups', 'Paid member-only groups', '/groups'],
  ]),

  // 9. Pages
  ...makeCat('Pages', 'page', 'Flag', [
    ['Create page', 'Create business or creator pages', '/pages'],
    ['CTA button', 'Custom Call-To-Action button on pages', '/pages'],
    ['Roles', 'Assign page admins, editors & moderators', '/pages'],
    ['Inbox', 'Manage messages sent to pages', '/chat'],
    ['Insights', 'Page reach, followers, and view stats', '/creator'],
    ['Schedule post', 'Schedule upcoming page posts', '/pages'],
    ['Boost', 'Boost page posts into sponsored ads', '/ads'],
    ['Ads manager', 'Manage ad campaigns for pages', '/ads'],
    ['Shop', 'Sell products directly from a page', '/marketplace'],
    ['Services', 'List business services on page', '/pages'],
    ['Jobs', 'Publish job openings from a page', '/pages'],
    ['Reviews', 'Customer ratings and reviews', '/pages'],
    ['Verification badge', 'Blue/Category verified badge on page', '/creator'],
    ['Auto-reply', 'Automatic greeting & away messages', '/pages'],
    ['Saved replies', 'Reusable quick reply templates', '/pages'],
  ]),

  // 10. Marketplace
  ...makeCat('Marketplace', 'market', 'ShoppingBag', [
    ['Sell item', 'Create new product listings', '/marketplace'],
    ['Buy', 'Browse and buy local items', '/marketplace'],
    ['Categories', 'Filter listings by category', '/marketplace'],
    ['Vehicles', 'Buy and sell cars, bikes & vehicles', '/marketplace'],
    ['Property', 'Homes, flats & rentals listings', '/marketplace'],
    ['Jobs', 'Local job listings board', '/marketplace'],
    ['Save items', 'Bookmark marketplace listings', '/saved'],
    ['Seller rating', 'Trust scores and seller reviews', '/marketplace'],
    ['Message seller', 'Direct chat with sellers', '/chat'],
    ['Boost listing', 'Promote marketplace listings with ads', '/ads'],
  ]),

  // 11. Events
  ...makeCat('Events', 'event', 'Calendar', [
    ['Create event', 'Publish public, private, or online events', '/events'],
    ['Invite', 'Invite friends to events', '/events'],
    ['RSVP', 'Going / Interested attendance buttons', '/events'],
    ['Reminders', 'Event notifications and alerts', '/notifications'],
    ['Co-hosts', 'Add co-hosts to manage events', '/events'],
    ['Tickets', 'Ticket URL and admission info', '/events'],
    ['Nearby events', 'Discover local community events', '/events'],
    ['Birthdays', 'Upcoming friend birthdays view', '/friends'],
  ]),

  // 12. Video & Live
  ...makeCat('Video & Live', 'video', 'Tv', [
    ['Live video', 'Broadcast live video streams', '/watch'],
    ['Schedule live', 'Announce upcoming live broadcasts', '/watch'],
    ['Live with guests', 'Multi-guest co-stream sessions', '/watch'],
    ['Watch party', 'Synchronized group video watching', '/watch'],
    ['Playlists', 'Organize videos into series/playlists', '/watch'],
    ['Insights', 'Watch time and retention metrics', '/creator'],
    ['Monetization', 'Ad breaks and video payouts', '/creator'],
    ['Captions', 'Closed captions and subtitles toggle', '/watch'],
    ['Autoplay', 'Control automatic video playback', '/settings'],
  ]),

  // 13. Fundraisers & Social Good
  ...makeCat('Fundraisers & Social Good', 'fundraiser', 'HeartHandshake', [
    ['Fundraiser', 'Launch charity & personal fundraisers', '/fundraisers'],
    ['Donate button', 'Quick pledge / donate action button', '/fundraisers'],
    ['Crisis response', 'Community crisis relief campaigns', '/fundraisers'],
    ['Safety check', 'Mark yourself safe during emergencies', '/fundraisers'],
    ['Blood donation', 'Blood donor requests and matching', '/fundraisers'],
    ['Community help', 'Offer or request neighborhood assistance', '/fundraisers'],
  ]),

  // 14. Gaming
  ...makeCat('Gaming', 'gaming', 'Gamepad2', [
    ['Gaming videos', 'Curated gaming clips and highlights', '/gaming'],
    ['Instant games', 'Play lightweight embedded browser games', '/gaming'],
    ['Live gaming', 'Live streams from gaming creators', '/gaming'],
    ['Gaming groups', 'Communities for gamers & clans', '/groups'],
    ['Tournaments', 'Esports brackets and community cups', '/gaming'],
  ]),

  // 15. Saved & Others
  ...makeCat('Saved & Others', 'other', 'Bookmark', [
    ['Saved', 'Bookmarked posts, reels, and listings', '/saved'],
    ['Memories', 'On This Day retrospective feed', '/memories'],
    ['Feeds', 'Chronological & custom feed filters', '/feeds'],
    ['Ads Manager', 'Self-serve advertising center', '/ads'],
    ['Payments/Orders', 'Wallet, deposits, and order history', '/ads'],
    ['Jobs', 'Browse open jobs and listings', '/marketplace'],
    ['News', 'Curated announcements and news feed', '/feeds'],
    ['Dating', 'Optional social discovery module', '/menu'],
    ['Avatars', 'Custom avatar creation & profile stickers', '/profile'],
  ]),

  // 16. Settings & Privacy
  ...makeCat('Settings & Privacy', 'settings', 'Settings', [
    ['Accounts center', 'Centralized account & profile settings', '/settings'],
    ['Personal details', 'Email, phone, and birthday management', '/settings'],
    ['Password/security', 'Change password and session controls', '/settings'],
    ['2FA', 'Two-factor authentication option', '/settings'],
    ['Login alerts', 'Notify on unrecognized sign-ins', '/settings'],
    ['Language', 'UI language switcher (English/Bangla/Global)', '/settings/language'],
    ['Dark mode', 'Light and dark theme switcher', '/settings'],
    ['Notifications', 'Email, push, and in-app alert controls', '/settings'],
    ['Who can see posts', 'Default post privacy audience', '/settings'],
    ['Friend request control', 'Who can send friend requests', '/settings'],
    ['Search lookup', 'Allow lookup by email or phone', '/settings'],
    ['Blocking', 'Manage blocked users list', '/settings'],
    ['Muted words', 'Filter unwanted words from feed/comments', '/settings'],
    ['Comment controls', 'Restrict who can comment on posts', '/settings'],
    ['Tag review', 'Approve tags before appearing on profile', '/settings'],
    ['Ad preferences', 'Manage ad personalization settings', '/settings'],
    ['Download info', 'Export personal account data', '/settings'],
    ['Deactivate/Delete account', 'Permanently delete user account', '/settings'],
    ['Legacy contact', 'Designate account legacy contact', '/settings'],
  ]),

  // 17. Security & Safety
  ...makeCat('Security & Safety', 'security', 'ShieldCheck', [
    ['Security checkup', 'Interactive account security review', '/settings'],
    ['Privacy checkup', 'Guided privacy audit wizard', '/settings'],
    ['Report', 'Report abusive posts, users, or listings', '/help'],
    ['Block', 'One-click user blocking', '/settings'],
    ['Hacked account recovery', 'Account recovery help workflow', '/help'],
    ['Login approvals', 'Approve logins from new devices', '/settings'],
    ['Backup codes', 'Generate one-time recovery codes', '/settings'],
  ]),

  // 18. Monetization
  ...makeCat('Monetization', 'monetize', 'Coins', [
    ['Content monetization', 'Creator monetization eligibility & program', '/creator'],
    ['In-stream ads', 'Video & feed sponsored ad revenue share', '/creator'],
    ['Subscriptions', 'Paid creator supporter subscriptions', '/creator'],
    ['Stars', 'Virtual gifting and tips for creators', '/creator'],
    ['Branded content', 'Paid partnership & brand tag disclosures', '/creator'],
    ['Bonus programs', 'Performance-based creator bonuses', '/creator'],
    ['Payout settings', 'bKash/Nagad/Bank payout accounts', '/creator'],
  ]),

  // 19. Language & Region
  ...makeCat('Language & Region', 'lang', 'Globe', [
    ['Multi-language', 'Switch between English, Bangla & global languages', '/settings/language'],
    ['Auto-translate', 'Translate posts and comments inline', '/settings/language'],
    ['Region-specific features', 'Target features by country code', '/settings/language'],
  ]),
];

export const DEFAULT_NAV_MENUS: Omit<NavMenuItem, 'createdAt' | 'updatedAt'>[] = [
  { id: 'top_home', label: 'Home', icon: 'Home', route: '/', placement: 'top', order: 0, visible: true, featureKey: 'nav_home_feed' },
  { id: 'top_reels', label: 'Reels', icon: 'Film', route: '/shorts', placement: 'top', order: 1, visible: true, featureKey: 'nav_reels' },
  { id: 'top_watch', label: 'Watch', icon: 'Tv', route: '/watch', placement: 'top', order: 2, visible: true, featureKey: 'nav_watch_video' },
  { id: 'top_friends', label: 'Friends', icon: 'Users', route: '/friends', placement: 'top', order: 3, visible: true, featureKey: 'nav_friends' },
  { id: 'top_marketplace', label: 'Marketplace', icon: 'ShoppingBag', route: '/marketplace', placement: 'top', order: 4, visible: true, featureKey: 'nav_marketplace' },
  { id: 'top_menu', label: 'Menu', icon: 'LayoutGrid', route: '/menu', placement: 'top', order: 5, visible: true, featureKey: 'nav_menu' },

  { id: 'side_home', label: 'Home', icon: 'Home', route: '/', placement: 'sidebar', order: 0, visible: true, featureKey: 'nav_home_feed' },
  { id: 'side_feeds', label: 'Feeds', icon: 'Newspaper', route: '/feeds', placement: 'sidebar', order: 1, visible: true, featureKey: 'other_feeds' },
  { id: 'side_watch', label: 'Watch', icon: 'Tv', route: '/watch', placement: 'sidebar', order: 2, visible: true, featureKey: 'nav_watch_video' },
  { id: 'side_reels', label: 'Reels', icon: 'Film', route: '/shorts', placement: 'sidebar', order: 3, visible: true, featureKey: 'nav_reels' },
  { id: 'side_friends', label: 'Friends', icon: 'Users', route: '/friends', placement: 'sidebar', order: 4, visible: true, featureKey: 'nav_friends' },
  { id: 'side_chat', label: 'Messages', icon: 'MessageCircle', route: '/chat', placement: 'sidebar', order: 5, visible: true },
  { id: 'side_pages', label: 'Pages', icon: 'Flag', route: '/pages', placement: 'sidebar', order: 6, visible: true, featureKey: 'page_create_page' },
  { id: 'side_groups', label: 'Groups', icon: 'UsersRound', route: '/groups', placement: 'sidebar', order: 7, visible: true, featureKey: 'group_create_group' },
  { id: 'side_events', label: 'Events', icon: 'Calendar', route: '/events', placement: 'sidebar', order: 8, visible: true, featureKey: 'event_create_event' },
  { id: 'side_fundraisers', label: 'Fundraisers', icon: 'HeartHandshake', route: '/fundraisers', placement: 'sidebar', order: 9, visible: true, featureKey: 'fundraiser_fundraiser' },
  { id: 'side_gaming', label: 'Gaming', icon: 'Gamepad2', route: '/gaming', placement: 'sidebar', order: 10, visible: true, featureKey: 'gaming_gaming_videos' },
  { id: 'side_memories', label: 'Memories', icon: 'Clock', route: '/memories', placement: 'sidebar', order: 11, visible: true, featureKey: 'other_memories' },
  { id: 'side_marketplace', label: 'Marketplace', icon: 'ShoppingBag', route: '/marketplace', placement: 'sidebar', order: 12, visible: true, featureKey: 'nav_marketplace' },
  { id: 'side_ads', label: 'Ad Center', icon: 'Megaphone', route: '/ads', placement: 'sidebar', order: 13, visible: true, featureKey: 'other_ads_manager' },
  { id: 'side_creator', label: 'Creator Dashboard', icon: 'BarChart3', route: '/creator', placement: 'sidebar', order: 14, visible: true, featureKey: 'monetize_content_monetization' },
  { id: 'side_saved', label: 'Saved', icon: 'Bookmark', route: '/saved', placement: 'sidebar', order: 15, visible: true, featureKey: 'other_saved' },
  { id: 'side_settings', label: 'Settings & Privacy', icon: 'Settings', route: '/settings', placement: 'sidebar', order: 16, visible: true },
  { id: 'side_help', label: 'Help & Support', icon: 'HelpCircle', route: '/help', placement: 'sidebar', order: 17, visible: true },
  { id: 'side_admin', label: 'Admin Panel', icon: 'Shield', route: '/admin', placement: 'sidebar', order: 18, visible: true, requiresAdmin: true },

  { id: 'bot_home', label: 'Home', icon: 'Home', route: '/', placement: 'bottom', order: 0, visible: true, featureKey: 'nav_home_feed' },
  { id: 'bot_reels', label: 'Reels', icon: 'Film', route: '/shorts', placement: 'bottom', order: 1, visible: true, featureKey: 'nav_reels' },
  { id: 'bot_friends', label: 'Friends', icon: 'Users', route: '/friends', placement: 'bottom', order: 2, visible: true, featureKey: 'nav_friends' },
  { id: 'bot_marketplace', label: 'Market', icon: 'ShoppingBag', route: '/marketplace', placement: 'bottom', order: 3, visible: true, featureKey: 'nav_marketplace' },
  { id: 'bot_menu', label: 'Menu', icon: 'Menu', route: '/menu', placement: 'bottom', order: 4, visible: true, featureKey: 'nav_menu' },
];

export const ADMIN_PERMISSION_MODULES = [
  'dashboard',
  'features',
  'menus',
  'users',
  'content',
  'reports',
  'communities',
  'marketplace',
  'events',
  'messenger',
  'monetization',
  'ads',
  'broadcast',
  'announcement',
  'roles',
  'settings',
  'languages',
  'storage',
  'security',
  'audit',
  'analytics',
] as const;

export const SEED_ROLES: Omit<AdminRoleDefinition, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    description: 'Full unrestricted control across all 21 platform modules.',
    isSystem: true,
    permissions: Object.fromEntries(ADMIN_PERMISSION_MODULES.map((m) => [m, true])),
  },
  {
    id: 'admin',
    name: 'Admin',
    description: 'Day-to-day platform administration excluding role deletion.',
    isSystem: true,
    permissions: Object.fromEntries(
      ADMIN_PERMISSION_MODULES.map((m) => [m, m !== 'roles'])
    ),
  },
  {
    id: 'moderator',
    name: 'Moderator',
    description: 'Content moderation, reports, communities, and user safety.',
    isSystem: true,
    permissions: {
      dashboard: true,
      content: true,
      reports: true,
      communities: true,
      marketplace: true,
      events: true,
      users: true,
      analytics: true,
    },
  },
  {
    id: 'editor',
    name: 'Editor',
    description: 'Manages announcements, broadcasts, languages, and menu labels.',
    isSystem: true,
    permissions: {
      dashboard: true,
      menus: true,
      broadcast: true,
      announcement: true,
      languages: true,
      features: true,
    },
  },
  {
    id: 'support',
    name: 'Support',
    description: 'Handles user reports, support tickets, and account lookup.',
    isSystem: true,
    permissions: {
      dashboard: true,
      users: true,
      reports: true,
      broadcast: true,
    },
  },
];

export const DEFAULT_SITE_SETTINGS: SiteSettingsConfig = {
  siteName: 'Esomaz',
  tagline: 'Modern Social Media Platform',
  logoUrl: '/assets/aistudio/logo_46607eac.png',
  faviconUrl: '/assets/aistudio/logo_46607eac.png',
  primaryColor: '#0866FF',
  defaultLanguage: 'en',
  maintenanceMode: false,
  maintenanceMessage: 'Esomaz is currently undergoing scheduled maintenance. Please check back shortly.',
  registrationEnabled: true,
  minAge: 13,
  termsUrl: '',
  privacyUrl: '',
  seoTitle: 'Esomaz — Modern Social Media Platform',
  seoDescription: 'Connect with friends, share reels, stories, groups, pages, events, and marketplace listings on Esomaz.',
  smtpHost: '',
  smtpFrom: '',
  googleLoginEnabled: true,
  phoneLoginEnabled: true,
  maxImageSizeMB: 10,
  maxVideoSizeMB: 50,
  allowedFileTypes: 'image/jpeg,image/png,image/webp,video/mp4,video/webm',
  spamWords: ['spam', 'scam', 'phishing'],
  rateLimitPerMinute: 60,
  failedLoginAlertThreshold: 5,
};

export const DEFAULT_MESSENGER_CONFIG: MessengerControlConfig = {
  callsEnabled: true,
  voiceMessagesEnabled: true,
  disappearingMessagesEnabled: true,
  vanishModeEnabled: true,
  groupChatEnabled: true,
  fileSendEnabled: true,
  maxFileSizeMB: 10,
  e2eeNoticeText: 'Messages are protected with private participant access controls.',
};

export const DEFAULT_BANNER_CONFIG: SiteBannerConfig = {
  enabled: false,
  displayType: 'banner',
  tone: 'info',
  title: 'Welcome to Esomaz',
  message: '',
  ctaLabel: '',
  ctaUrl: '',
};

/**
 * Seeds all 19 categories of feature flags, default nav menus, admin roles,
 * and default site/messenger/banner settings in safe Firestore writeBatch chunks.
 */
export async function seedAdminCatalog(
  db: Firestore,
  options?: { includeMenus?: boolean; includeRoles?: boolean; includeSettings?: boolean }
): Promise<{ featuresCount: number; menusCount: number; rolesCount: number }> {
  const includeMenus = options?.includeMenus ?? true;
  const includeRoles = options?.includeRoles ?? true;
  const includeSettings = options?.includeSettings ?? true;

  // Firestore batch limit is 500 ops; chunk at 350 to stay very safe
  const ops: Array<{ type: 'set'; ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  SEED_FEATURES.forEach((f, idx) => {
    ops.push({
      type: 'set',
      ref: doc(collection(db, 'featureFlags'), f.id),
      data: {
        key: f.key,
        name: f.name,
        description: f.description,
        icon: f.icon,
        category: f.category,
        status: f.status || 'enabled',
        visibility: f.visibility || 'all',
        targetCountries: [],
        order: idx,
        parentId: f.parentId || '',
        route: f.route || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  });

  if (includeMenus) {
    DEFAULT_NAV_MENUS.forEach((m) => {
      ops.push({
        type: 'set',
        ref: doc(collection(db, 'navMenus'), m.id),
        data: {
          label: m.label,
          icon: m.icon,
          route: m.route,
          placement: m.placement,
          order: m.order,
          visible: m.visible,
          requiresAdmin: Boolean(m.requiresAdmin),
          featureKey: m.featureKey || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    });
  }

  if (includeRoles) {
    SEED_ROLES.forEach((r) => {
      ops.push({
        type: 'set',
        ref: doc(collection(db, 'adminRoles'), r.id),
        data: {
          name: r.name,
          description: r.description || '',
          permissions: r.permissions,
          isSystem: Boolean(r.isSystem),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
      });
    });
  }

  if (includeSettings) {
    ops.push({
      type: 'set',
      ref: doc(db, 'settings', 'siteConfig'),
      data: { ...DEFAULT_SITE_SETTINGS, updatedAt: serverTimestamp() },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'settings', 'messengerConfig'),
      data: { ...DEFAULT_MESSENGER_CONFIG, updatedAt: serverTimestamp() },
    });
    ops.push({
      type: 'set',
      ref: doc(db, 'settings', 'siteBanner'),
      data: { ...DEFAULT_BANNER_CONFIG, updatedAt: serverTimestamp() },
    });
  }

  const CHUNK = 300;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const op of ops.slice(i, i + CHUNK)) {
      batch.set(op.ref, op.data, { merge: true });
    }
    await batch.commit();
  }

  return {
    featuresCount: SEED_FEATURES.length,
    menusCount: includeMenus ? DEFAULT_NAV_MENUS.length : 0,
    rolesCount: includeRoles ? SEED_ROLES.length : 0,
  };
}
