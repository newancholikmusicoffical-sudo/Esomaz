export type LanguageCode = 'bn' | 'en' | 'hi' | 'ur' | 'ar' | 'es' | 'fr';

export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';

export type NavTab =
  | 'feed'
  | 'shorts'
  | 'friends'
  | 'notifications'
  | 'pages'
  | 'groups'
  | 'marketplace'
  | 'ads'
  | 'creator'
  | 'chat'
  | 'profile'
  | 'saved'
  | 'settings'
  | 'help'
  | 'admin'
  | 'menu'
  | 'search';

export type VisibilityScope = 'public' | 'friends' | 'only_me';
export type PublicCommentScope = 'public' | 'friends' | 'mentioned';

export interface ConnectionVisibilitySettings {
  followers?: VisibilityScope;
  following?: VisibilityScope;
  friends?: VisibilityScope;
}

export interface PublicContentSettings {
  whoCanFollow?: 'public' | 'friends';
  publicPostComments?: PublicCommentScope;
  publicPostNotifications?: 'public' | 'friends';
  publicProfileInfo?: VisibilityScope;
}

export interface AccountsCenterSession {
  id: string;
  device: string;
  location: string;
  lastActive: string;
  current?: boolean;
}

export interface AccountsCenterPaymentMethod {
  id: 'bkash' | 'nagad' | 'rocket' | 'upay' | 'card' | 'bank';
  label: string;
  connected: boolean;
  accountHint?: string;
}

export interface AccountsCenterSettings {
  crossAccountLogin?: boolean;
  connectedStorySharing?: boolean;
  connectedPageSync?: boolean;
  identityConfirmed?: boolean;
  memorializationPreference?: 'legacy_contact' | 'delete_after_passing' | 'none';
  legacyContactName?: string;
  passkeyStatus?: 'not_configured' | 'active';
  adTopics?: string[];
  adPersonalization?: boolean;
  recentAdvertisersOptOut?: boolean;
  appPermissions?: Record<string, boolean>;
  paymentMethods?: AccountsCenterPaymentMethod[];
  sessions?: AccountsCenterSession[];
}

export interface UserSettings {
  darkMode?: 'light' | 'dark' | 'system';
  language?: LanguageCode;
  defaultPrivacy?: 'public' | 'friends' | 'only_me';
  friendRequestAudience?: 'everyone' | 'friends_of_friends';
  friendsListPrivacy?: 'public' | 'friends' | 'only_me';
  connectionVisibility?: ConnectionVisibilitySettings;
  publicContent?: PublicContentSettings;
  accountsCenter?: AccountsCenterSettings;
  showOnlineStatus?: boolean;
  hideReactionCounts?: boolean;
  twoFactorEnabled?: boolean;
  loginAlerts?: boolean;
  savedLogin?: boolean;
  autoplayVideos?: boolean;
  videoQuality?: 'auto' | 'high' | 'data_saver';
  soundsEnabled?: boolean;
  dailyTimeLimitMinutes?: number;
  quietMode?: boolean;
  captionsEnabled?: boolean;
  reducedMotion?: boolean;
  reviewTags?: boolean;
  storyPrivacy?: 'public' | 'friends' | 'only_me';
  shortsDefaultAudience?: 'public' | 'friends';
  moderationBadWords?: string[];
  notifLikes?: boolean;
  notifComments?: boolean;
  notifFriendRequests?: boolean;
  notifMessages?: boolean;
  notifEmail?: boolean;
  notifPush?: boolean;
}

export interface LinkedAccounts {
  instagram?: string;
  whatsapp?: string;
  youtube?: string;
  tiktok?: string;
  website?: string;
}

export type UserRole = 'user' | 'moderator' | 'admin';

export type VerifiedBadgeType = 'blue' | 'creator' | 'short_creator' | 'gaming';
export type VerificationBadgeCategory = 'creator' | 'short_creator' | 'gaming';
export type VerificationStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  displayName: string;
  nameLower: string;
  username?: string;
  emailNote?: string;
  photoURL?: string;
  coverURL?: string;
  bio?: string;
  work?: string;
  education?: string;
  currentCity?: string;
  relationshipStatus?: string;
  linkedAccounts?: LinkedAccounts;
  role?: UserRole;
  isVerified?: boolean;
  badgeType?: VerifiedBadgeType | '';
  verificationStatus?: VerificationStatus;
  isModerator?: boolean;
  isAdmin?: boolean;
  isPopular?: boolean;
  isBanned?: boolean;
  isProfileLocked?: boolean;
  monetizationStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  totalViews?: number;
  followersCount?: number;
  followingCount?: number;
  friendsCount?: number;
  isOnline?: boolean;
  lastSeen?: unknown;
  settings?: Pick<UserSettings, 'connectionVisibility' | 'publicContent'>;
  copyrightStrikesCount?: number;
  twoFactorEnabled?: boolean;
  passkeyStatus?: 'not_configured' | 'active';
  accountStatus?: 'active' | 'deactivated' | 'deletion_requested';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email?: string;
  phone?: string;
  birthday?: string;
  walletBalance?: number;
  earningsBalance?: number;
  settings?: UserSettings;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedPostRef {
  originalPostId: string;
  originalAuthorId: string;
  originalAuthorName: string;
  originalContent?: string;
  originalMediaURL?: string;
  originalMediaType?: string;
}

export interface PostItem {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  text?: string;
  mediaURL?: string;
  mediaType: 'none' | 'image' | 'video' | 'link' | 'short';
  mediaURLs?: string[];
  privacy: 'public' | 'friends' | 'only_me';
  feeling?: string;
  bgColor?: string;
  linkUrl?: string;
  linkType?: '' | 'youtube' | 'video' | 'web';
  isBrandedContent?: boolean;
  brandName?: string;
  mentionedUserIds?: string[];
  communityId?: string;
  communityType?: '' | 'page' | 'group';
  communityName?: string;
  sharedPost?: SharedPostRef | null;
  likesCount?: number;
  commentsCount?: number;
  shareCount?: number;
  viewsCount?: number;
  reactionCounts?: Partial<Record<ReactionType, number>>;
  isAnnouncement?: boolean;
  isShort?: boolean;
  commentControl?: '' | PublicCommentScope;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PostReaction {
  id: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  userVerified?: boolean;
  type: ReactionType;
  createdAt?: unknown;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  text: string;
  parentCommentId?: string | null;
  createdAt?: unknown;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  mediaURL?: string;
  mediaType: 'image' | 'video' | 'text';
  caption?: string;
  bgColor?: string;
  expiresAt?: unknown;
  createdAt?: unknown;
}

export interface ShortItem {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  title?: string;
  videoURL: string;
  sourceType: 'storage' | 'url' | 'youtube';
  likesCount?: number;
  commentsCount?: number;
  shareCount?: number;
  viewsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PageItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  profileImage?: string;
  coverImage?: string;
  creatorId: string;
  creatorName: string;
  admins: string[];
  editors?: string[];
  moderators: string[];
  followersCount?: number;
  isVerified?: boolean;
  badgeType?: VerifiedBadgeType | '';
  verificationStatus?: VerificationStatus;
  monetizationStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  profileImage?: string;
  coverImage?: string;
  creatorId: string;
  creatorName: string;
  admins: string[];
  moderators: string[];
  members: string[];
  membersCount?: number;
  privacy?: 'public' | 'private';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendshipItem {
  id: string;
  users: string[];
  requesterId: string;
  receiverId: string;
  status: 'pending' | 'accepted';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlockItem {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedName?: string;
  createdAt?: unknown;
}

export interface ChatThread {
  id: string;
  participants: string[];
  participantInfo?: Record<string, { displayName: string; photoURL?: string; isVerified?: boolean }>;
  lastMessage?: string;
  lastSenderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  receiverId: string;
  text?: string;
  imageURL?: string;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  actorId: string;
  actorName: string;
  actorPhoto?: string;
  type: string;
  message: string;
  targetId?: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface MarketplaceItem {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerPhoto?: string;
  sellerVerified?: boolean;
  title: string;
  price: number;
  category: string;
  condition: 'new' | 'used';
  location: string;
  description?: string;
  phone?: string;
  imageURLs?: string[];
  status: 'available' | 'sold' | 'removed';
  isFeatured?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentMethodType =
  | 'bkash'
  | 'nagad'
  | 'rocket'
  | 'upay'
  | 'card'
  | 'bank'
  | 'sslcommerz'
  | 'card_bank_ssl';

export interface FundRequest {
  id: string;
  userId: string;
  userName: string;
  amount: number;
  paymentMethod: PaymentMethodType;
  senderNumber: string;
  trxId: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdCampaign {
  id: string;
  advertiserId: string;
  advertiserName: string;
  title: string;
  targetUrl?: string;
  targetPostId?: string;
  description?: string;
  mediaURL?: string;
  mediaType?: 'image' | 'video';
  packageId?: string;
  packageName?: string;
  budget: number;
  durationDays: number;
  paymentMethod: PaymentMethodType;
  status: 'pending' | 'approved' | 'rejected';
  impressions?: number;
  clicks?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdPaymentRecord {
  id: string;
  adId: string;
  advertiserId: string;
  advertiserName?: string;
  paymentMethod: PaymentMethodType;
  senderNumber: string;
  trxId: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdPackage {
  id: string;
  name: string;
  price: number;
  durationDays: number;
  estimatedReach?: string;
  features?: string[];
  isActive: boolean;
  allowCustomBudget?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentConfig {
  bkashNumber?: string;
  nagadNumber?: string;
  rocketNumber?: string;
  upayNumber?: string;
  bankDetails?: string;
  sslInfo?: string;
  instructions?: string;
  updatedAt?: unknown;
}

export interface MediaConfig {
  cloudinaryCloudName?: string;
  cloudinaryUploadPreset?: string;
  updatedAt?: unknown;
}

export interface MonetizationConfig {
  requiredFollowers: number;
  requiredViews: number;
  requiredPosts: number;
  updatedAt?: unknown;
}

export type FallbackAdNetworkType = 'none' | 'adsterra' | 'startio' | 'custom';

export interface AdsterraNetworkConfig {
  enabled: boolean;
  placementType: 'banner' | 'native' | 'direct_link';
  scriptTag: string;
  iframeSrc: string;
  bannerImageUrl: string;
  clickUrl: string;
  title: string;
  description: string;
}

export interface StartioNetworkConfig {
  enabled: boolean;
  appId: string;
  placementTag: string;
  scriptCode: string;
  bannerImageUrl: string;
  clickUrl: string;
  title: string;
  description: string;
}

export interface CustomAdNetworkConfig {
  enabled: boolean;
  zoneId: string;
  htmlScript: string;
  bannerImageUrl: string;
  clickUrl: string;
  title: string;
  description: string;
}

export interface AdNetworksConfig {
  activeFallbackNetwork: FallbackAdNetworkType;
  adsterra: AdsterraNetworkConfig;
  startio: StartioNetworkConfig;
  custom: CustomAdNetworkConfig;
  // Start.io Video Ads configuration (Shorts & Video Player pre-roll / interstitial)
  startioVideoEnabled: boolean;
  startioAppId: string;
  startioPlacementId: string;
  startioVideoTagUrl: string;
  startioEmbedHtml: string;
  startioVideoFallbackMediaUrl?: string;
  startioVideoClickUrl?: string;
  startioVideoTitle?: string;
  videoAdFrequency: number;
  skipAfterSeconds: number;
  updatedAt?: unknown;
}

export interface AdRevenueConfig {
  ratePerViewPost: number;
  ratePerViewVideo: number;
  ratePerViewShort: number;
  minUniqueWatchMs: number;
  updatedAt?: unknown;
}

export interface MonetizationApplication {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  targetType: 'profile' | 'page';
  targetId: string;
  targetName?: string;
  followersCount?: number;
  viewsCount?: number;
  postsCount?: number;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userName: string;
  amount: number;
  method: 'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank';
  accountNumber: string;
  accountDetails?: string;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  userName: string;
  targetType: 'profile' | 'page';
  targetId: string;
  targetName?: string;
  badgeType?: VerifiedBadgeType;
  channelLink?: string;
  followerCount?: string;
  proofDetails?: string;
  reason?: string;
  rejectionReason?: string;
  idType?: 'nid' | 'passport' | 'driving_license';
  fullName?: string;
  documentNumber?: string;
  documentImageURL?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'post' | 'comment' | 'user' | 'short' | 'marketplace';
  targetId: string;
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  category: string;
  subject: string;
  message: string;
  screenshotURL?: string;
  status: 'open' | 'in_review' | 'resolved';
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRevenueEntry {
  id: string;
  sourceType: 'ad_impression' | 'ad_campaign' | 'monetization_split';
  creatorId?: string;
  postId?: string;
  totalAmount: number;
  creatorShare: number;
  platformShare: number;
  reason?: string;
  createdAt?: unknown;
}

export interface SavedItem {
  id: string;
  userId: string;
  itemId: string;
  itemType: 'post' | 'short' | 'marketplace';
  snapshot?: Record<string, unknown>;
  createdAt?: unknown;
}

export interface EventItem {
  id: string;
  title: string;
  description?: string;
  hostId: string;
  hostName: string;
  hostPhoto?: string;
  eventType: 'public' | 'private' | 'online';
  category?: string;
  location?: string;
  dateTime: string;
  coverURL?: string;
  goingIds: string[];
  interestedIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FundraiserItem {
  id: string;
  title: string;
  description?: string;
  creatorId: string;
  creatorName: string;
  creatorPhoto?: string;
  category: 'charity' | 'medical' | 'blood_donation' | 'crisis' | 'community' | 'climate';
  goalAmount: number;
  raisedAmount: number;
  supportersCount: number;
  coverURL?: string;
  contactInfo?: string;
  status: 'active' | 'completed' | 'closed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

// =========================================================
// ADMIN PANEL & DYNAMIC FEATURE MANAGER
// =========================================================
export type FeatureStatus = 'enabled' | 'disabled' | 'hidden' | 'coming_soon';
export type FeatureVisibility = 'all' | 'verified' | 'admin' | 'country';

export interface FeatureFlag {
  id: string;
  key: string;
  name: string;
  description?: string;
  icon: string;
  category: string;
  status: FeatureStatus;
  visibility: FeatureVisibility;
  targetCountries?: string[];
  order: number;
  parentId?: string;
  route?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NavPlacement = 'top' | 'bottom' | 'sidebar' | 'all';

export interface NavMenuItem {
  id: string;
  label: string;
  icon: string;
  route: string;
  placement: NavPlacement;
  order: number;
  visible: boolean;
  requiresAdmin?: boolean;
  featureKey?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AdminModuleId =
  | 'overview'
  | 'features'
  | 'menus'
  | 'users'
  | 'content'
  | 'reports'
  | 'communities'
  | 'marketplace'
  | 'events'
  | 'messenger'
  | 'monetization'
  | 'ads'
  | 'packages'
  | 'payments'
  | 'verification'
  | 'broadcast'
  | 'announcement'
  | 'roles'
  | 'settings'
  | 'languages'
  | 'storage'
  | 'security'
  | 'audit'
  | 'analytics'
  | 'pageAccess'
  | 'privacyControls'
  | 'accountsSecurity'
  | 'copyrightStrikes';

export interface AdminRoleDefinition {
  id: string;
  name: string;
  description?: string;
  permissions: Record<string, boolean>;
  isSystem?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorEmail?: string;
  action: string;
  module: string;
  targetId?: string;
  targetLabel?: string;
  details?: string;
  createdAt?: unknown;
}

export interface SiteSettingsConfig {
  siteName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  primaryColor: string;
  defaultLanguage: LanguageCode;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  registrationEnabled: boolean;
  minAge: number;
  termsUrl: string;
  privacyUrl: string;
  seoTitle: string;
  seoDescription: string;
  smtpHost: string;
  smtpFrom: string;
  googleLoginEnabled: boolean;
  phoneLoginEnabled: boolean;
  maxImageSizeMB: number;
  maxVideoSizeMB: number;
  allowedFileTypes: string;
  spamWords: string[];
  rateLimitPerMinute: number;
  failedLoginAlertThreshold: number;
  updatedAt?: unknown;
}

export interface MessengerControlConfig {
  callsEnabled: boolean;
  voiceMessagesEnabled: boolean;
  disappearingMessagesEnabled: boolean;
  vanishModeEnabled: boolean;
  groupChatEnabled: boolean;
  fileSendEnabled: boolean;
  maxFileSizeMB: number;
  e2eeNoticeText: string;
  updatedAt?: unknown;
}

export interface SiteBannerConfig {
  enabled: boolean;
  displayType: 'banner' | 'popup';
  tone: 'info' | 'warning' | 'success' | 'danger';
  title: string;
  message: string;
  ctaLabel: string;
  ctaUrl: string;
  updatedAt?: unknown;
}

export interface BroadcastRecord {
  id: string;
  title: string;
  message: string;
  channel: 'in_app' | 'email' | 'push';
  audience: 'all' | 'verified' | 'creators' | 'admins';
  sentBy: string;
  sentByName: string;
  recipientCount: number;
  status: 'sent' | 'scheduled';
  scheduledAt?: string;
  createdAt?: unknown;
}

export interface SecurityLogEntry {
  id: string;
  eventType: string;
  email?: string;
  userId?: string;
  ip?: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt?: unknown;
}

export interface IpBlockEntry {
  id: string;
  ip: string;
  reason: string;
  blockedBy: string;
  createdAt?: unknown;
}

export interface LanguagePack {
  id: string;
  code: string;
  name: string;
  nativeName: string;
  isDefault: boolean;
  enabled: boolean;
  entries: Record<string, string>;
  updatedAt?: unknown;
}

export type CopyrightContentType = 'post' | 'image' | 'video' | 'short';
export type CopyrightStrikeStatus =
  | 'pending'
  | 'strike_issued'
  | 'content_removed'
  | 'dismissed'
  | 'appeal_pending'
  | 'appeal_approved'
  | 'appeal_rejected';

export interface CopyrightStrike {
  id: string;
  reporterId: string;
  reporterName: string;
  targetUserId: string;
  targetUserName: string;
  contentType: CopyrightContentType;
  contentId: string;
  contentPreviewURL?: string;
  contentTitle?: string;
  originalProofUrl: string;
  reason: string;
  declarationAccepted: boolean;
  status: CopyrightStrikeStatus;
  appealText?: string;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivacyDefaultsConfig {
  followersVisibility: VisibilityScope;
  followingVisibility: VisibilityScope;
  friendsVisibility: VisibilityScope;
  whoCanFollow: 'public' | 'friends';
  publicPostComments: PublicCommentScope;
  publicPostNotifications: 'public' | 'friends';
  publicProfileInfo: VisibilityScope;
  updatedAt?: unknown;
}


