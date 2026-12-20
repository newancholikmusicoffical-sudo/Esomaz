import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Flag,
  Pencil,
  Plus,
  Send,
  Shield,
  Trash2,
  UploadCloud,
  UserPlus,
  Users,
} from 'lucide-react';
import { db, deleteMediaBatch, uploadMediaFile, validateMediaFile } from '../firebase';
import { GroupItem, FriendshipItem, PageItem, PostItem, UserProfile } from '../types';
import { PostCard } from './PostCard';
import { CategoryVerifiedBadge, Modal, UserAvatar } from './SharedUI';

export function PagesAndGroupsView({
  mode,
  selectedId,
  onSelectId,
  currentUser,
  allUsers,
  pages,
  groups,
  posts,
  friendships = [],
  isAdmin,
  onOpenProfile,
  onToast,
}: {
  mode: 'pages' | 'groups';
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  pages: PageItem[];
  groups: GroupItem[];
  posts: PostItem[];
  friendships?: FriendshipItem[];
  isAdmin: boolean;
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);

  // Create / Edit form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [profileImage, setProfileImage] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [profileFile, setProfileFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [groupPrivacy, setGroupPrivacy] = useState<'public' | 'private'>('public');
  const [saving, setSaving] = useState(false);

  // Community post composer
  const [postText, setPostText] = useState('');
  const [posting, setPosting] = useState(false);

  // Follow state for selected Page
  const [isFollowingPage, setIsFollowingPage] = useState(false);

  // Role assignment / Page Access Control state
  const [roleSearch, setRoleSearch] = useState('');
  const [accessPickerTab, setAccessPickerTab] = useState<'friends' | 'search'>('friends');
  const [transferTarget, setTransferTarget] = useState<UserProfile | null>(null);
  const [transferring, setTransferring] = useState(false);

  const selectedPage = useMemo(
    () => (mode === 'pages' && selectedId ? pages.find((p) => p.id === selectedId) || null : null),
    [mode, selectedId, pages]
  );

  const selectedGroup = useMemo(
    () => (mode === 'groups' && selectedId ? groups.find((g) => g.id === selectedId) || null : null),
    [mode, selectedId, groups]
  );

  useEffect(() => {
    if (!selectedPage) {
      setIsFollowingPage(false);
      return;
    }
    const followId = `${currentUser.uid}_page_${selectedPage.id}`;
    getDoc(doc(db, 'follows', followId))
      .then((s) => setIsFollowingPage(s.exists()))
      .catch(() => undefined);
  }, [selectedPage, currentUser.uid]);

  const resetForm = () => {
    setName('');
    setCategory('');
    setDescription('');
    setProfileImage('');
    setCoverImage('');
    setProfileFile(null);
    setCoverFile(null);
    setUploadProgress(0);
    setGroupPrivacy('public');
  };

  const openEditForActive = () => {
    const active = selectedPage || selectedGroup;
    if (!active) return;
    setName(active.name);
    setCategory(active.category);
    setDescription(active.description || '');
    setProfileImage(active.profileImage || '');
    setCoverImage(active.coverImage || '');
    setProfileFile(null);
    setCoverFile(null);
    setUploadProgress(0);
    if (selectedGroup) setGroupPrivacy(selectedGroup.privacy || 'public');
    setEditOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !category.trim()) return;
    setSaving(true);
    setUploadProgress(0);
    try {
      const folder = `${mode}/${currentUser.uid}`;
      const finalProfileUrl = profileFile
        ? await uploadMediaFile(profileFile, folder, (pct) => setUploadProgress(pct))
        : profileImage.trim();
      const finalCoverUrl = coverFile
        ? await uploadMediaFile(coverFile, folder, (pct) => setUploadProgress(pct))
        : coverImage.trim();

      if (mode === 'pages') {
        const ref = await addDoc(collection(db, 'pages'), {
          name: name.trim(),
          category: category.trim(),
          description: description.trim(),
          profileImage: finalProfileUrl,
          coverImage: finalCoverUrl,
          creatorId: currentUser.uid,
          creatorName: currentUser.displayName,
          admins: [currentUser.uid],
          editors: [],
          moderators: [],
          followersCount: 1,
          isVerified: false,
          monetizationStatus: 'none',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onToast('success', 'নতুন পেজ তৈরি হয়েছে!');
        onSelectId(ref.id);
      } else {
        const ref = await addDoc(collection(db, 'groups'), {
          name: name.trim(),
          category: category.trim(),
          description: description.trim(),
          profileImage: finalProfileUrl,
          coverImage: finalCoverUrl,
          creatorId: currentUser.uid,
          creatorName: currentUser.displayName,
          admins: [currentUser.uid],
          moderators: [],
          members: [currentUser.uid],
          membersCount: 1,
          privacy: groupPrivacy,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onToast('success', 'নতুন গ্রুপ তৈরি হয়েছে!');
        onSelectId(ref.id);
      }
      resetForm();
      setCreateOpen(false);
    } catch (err) {
      onToast(
        'error',
        err instanceof Error ? err.message : `${mode === 'pages' ? 'পেজ' : 'গ্রুপ'} তৈরি করা যায়নি।`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const active = selectedPage || selectedGroup;
    if (!active || !name.trim() || !category.trim()) return;
    setSaving(true);
    setUploadProgress(0);
    try {
      const folder = `${mode}/${currentUser.uid}`;
      const finalProfileUrl = profileFile
        ? await uploadMediaFile(profileFile, folder, (pct) => setUploadProgress(pct))
        : profileImage.trim();
      const finalCoverUrl = coverFile
        ? await uploadMediaFile(coverFile, folder, (pct) => setUploadProgress(pct))
        : coverImage.trim();

      const col = mode === 'pages' ? 'pages' : 'groups';
      const payload: Record<string, unknown> = {
        name: name.trim(),
        category: category.trim(),
        description: description.trim(),
        profileImage: finalProfileUrl,
        coverImage: finalCoverUrl,
        updatedAt: serverTimestamp(),
      };
      if (mode === 'groups') payload.privacy = groupPrivacy;
      await updateDoc(doc(db, col, active.id), payload);

      const replacedUrls: string[] = [];
      if (profileFile && active.profileImage && active.profileImage !== finalProfileUrl) {
        replacedUrls.push(active.profileImage);
      }
      if (coverFile && active.coverImage && active.coverImage !== finalCoverUrl) {
        replacedUrls.push(active.coverImage);
      }
      if (replacedUrls.length > 0) {
        await deleteMediaBatch(replacedUrls);
      }

      setProfileFile(null);
      setCoverFile(null);
      setUploadProgress(0);
      setEditOpen(false);
      onToast('success', 'তথ্য আপডেট করা হয়েছে!');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const target =
        mode === 'pages'
          ? pages.find((p) => p.id === id)
          : groups.find((g) => g.id === id);
      await deleteDoc(doc(db, mode === 'pages' ? 'pages' : 'groups', id));
      if (target) {
        await deleteMediaBatch([target.profileImage, target.coverImage]);
      }
      onSelectId(null);
      onToast('success', `${mode === 'pages' ? 'পেজ' : 'গ্রুপ'} ডিলিট করা হয়েছে।`);
    } catch {
      onToast('error', 'ডিলিট করা যায়নি।');
    }
  };

  const handleToggleFollowPage = async (page: PageItem) => {
    const followId = `${currentUser.uid}_page_${page.id}`;
    try {
      if (isFollowingPage) {
        await deleteDoc(doc(db, 'follows', followId));
        await updateDoc(doc(db, 'pages', page.id), {
          followersCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
        setIsFollowingPage(false);
        onToast('info', 'পেজ আনফলো করা হয়েছে।');
      } else {
        await setDoc(doc(db, 'follows', followId), {
          followerId: currentUser.uid,
          targetId: page.id,
          targetType: 'page',
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'pages', page.id), {
          followersCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        setIsFollowingPage(true);
        onToast('success', `${page.name} ফলো করছেন!`);
      }
    } catch {
      onToast('error', 'ফলো আপডেট করা যায়নি।');
    }
  };

  const handleToggleJoinGroup = async (group: GroupItem) => {
    const isMember = group.members.includes(currentUser.uid);
    try {
      await updateDoc(doc(db, 'groups', group.id), {
        members: isMember ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid),
        membersCount: increment(isMember ? -1 : 1),
        updatedAt: serverTimestamp(),
      });
      onToast(isMember ? 'info' : 'success', isMember ? 'গ্রুপ ত্যাগ করেছেন।' : 'গ্রুপে যোগ দিয়েছেন!');
    } catch {
      onToast('error', 'গ্রুপ মেম্বারশিপ আপডেট করা যায়নি।');
    }
  };

  const handleCommunityPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const active = selectedPage || selectedGroup;
    if (!active || !postText.trim() || posting) return;
    setPosting(true);
    try {
      await addDoc(collection(db, 'posts'), {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: Boolean(currentUser.isVerified),
        text: postText.trim(),
        mediaURL: '',
        mediaType: 'none',
        privacy: 'public',
        communityId: active.id,
        communityType: mode === 'pages' ? 'page' : 'group',
        communityName: active.name,
        likesCount: 0,
        commentsCount: 0,
        shareCount: 0,
        viewsCount: 0,
        reactionCounts: {},
        isAnnouncement: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPostText('');
      onToast('success', 'কমিউনিটিতে পোস্ট প্রকাশিত হয়েছে!');
    } catch {
      onToast('error', 'পোস্ট করা যায়নি।');
    } finally {
      setPosting(false);
    }
  };

  const handleRoleToggle = async (
    uid: string,
    roleType: 'admins' | 'editors' | 'moderators',
    add: boolean
  ) => {
    const active = selectedPage || selectedGroup;
    if (!active) return;
    if (mode === 'groups' && roleType === 'editors') return;
    try {
      await updateDoc(doc(db, mode === 'pages' ? 'pages' : 'groups', active.id), {
        [roleType]: add ? arrayUnion(uid) : arrayRemove(uid),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'Role permissions updated!');
    } catch {
      onToast('error', 'Could not update role permissions.');
    }
  };

  const handleTransferOwnership = async () => {
    if (!selectedPage || !transferTarget || transferring) return;
    if (selectedPage.creatorId !== currentUser.uid && !isAdmin) {
      onToast('error', 'Only the Page owner or a site admin can transfer ownership.');
      return;
    }
    setTransferring(true);
    try {
      await updateDoc(doc(db, 'pages', selectedPage.id), {
        creatorId: transferTarget.uid,
        creatorName: transferTarget.displayName,
        admins: arrayUnion(transferTarget.uid),
        updatedAt: serverTimestamp(),
      });
      onToast('success', `Page ownership transferred to ${transferTarget.displayName}.`);
      setTransferTarget(null);
    } catch {
      onToast('error', 'Failed to transfer ownership.');
    } finally {
      setTransferring(false);
    }
  };

  const acceptedFriends = useMemo(() => {
    const ids = new Set<string>();
    friendships.forEach((f) => {
      if (f.status === 'accepted' && f.users.includes(currentUser.uid)) {
        const other = f.users.find((id) => id !== currentUser.uid);
        if (other) ids.add(other);
      }
    });
    return allUsers.filter((u) => ids.has(u.uid));
  }, [friendships, allUsers, currentUser.uid]);

  const extractProfileId = (input: string) => {
    const trimmed = input.trim();
    const match = trimmed.match(/\/profile\/([a-zA-Z0-9_-]+)/);
    return match ? match[1] : trimmed;
  };

  const activeEntity = selectedPage || selectedGroup;
  const communityPosts = useMemo(
    () => (activeEntity ? posts.filter((p) => p.communityId === activeEntity.id) : []),
    [posts, activeEntity]
  );

  // Detail View for Selected Page or Group
  if (activeEntity) {
    const isCreatorOrAdmin =
      activeEntity.creatorId === currentUser.uid ||
      activeEntity.admins.includes(currentUser.uid) ||
      isAdmin;
    const isMod = activeEntity.moderators.includes(currentUser.uid);

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onSelectId(null)}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0866FF] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>সব {mode === 'pages' ? 'পেজ' : 'গ্রুপ'} দেখুন</span>
        </button>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="h-44 sm:h-56 bg-gradient-to-r from-[#0866FF] to-sky-600 relative">
            {activeEntity.coverImage && (
              <img
                src={activeEntity.coverImage}
                alt={activeEntity.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            )}
          </div>
          <div className="p-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 mb-4">
              <div className="flex items-end gap-3.5">
                <UserAvatar
                  src={activeEntity.profileImage}
                  name={activeEntity.name}
                  size={84}
                  className="ring-4 ring-white dark:ring-slate-900 bg-white"
                />
                <div className="pb-1">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{activeEntity.name}</span>
                    {selectedPage?.isVerified && (
                      <CategoryVerifiedBadge badgeType={selectedPage.badgeType || 'blue'} size={17} />
                    )}
                  </h1>
                  <div className="text-xs text-slate-500">
                    {activeEntity.category} ·{' '}
                    {selectedPage
                      ? `${selectedPage.followersCount || 0} ফলোয়ার`
                      : `${selectedGroup?.membersCount || selectedGroup?.members.length || 0} সদস্য`}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedPage ? (
                  <button
                    type="button"
                    onClick={() => handleToggleFollowPage(selectedPage)}
                    className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                      isFollowingPage
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                        : 'bg-[#0866FF] text-white'
                    }`}
                  >
                    {isFollowingPage ? 'ফলো করছেন' : 'পেজ ফলো করুন'}
                  </button>
                ) : selectedGroup ? (
                  <button
                    type="button"
                    onClick={() => handleToggleJoinGroup(selectedGroup)}
                    className={`px-4 py-2 rounded-full text-xs font-bold cursor-pointer ${
                      selectedGroup.members.includes(currentUser.uid)
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                        : 'bg-[#0866FF] text-white'
                    }`}
                  >
                    {selectedGroup.members.includes(currentUser.uid) ? 'সদস্য (ত্যাগ)' : 'গ্রুপে যোগ দিন'}
                  </button>
                ) : null}

                {isCreatorOrAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={openEditForActive}
                      className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>এডিট করুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRoleSearch('');
                        setAccessPickerTab('friends');
                        setRolesOpen(true);
                      }}
                      className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Shield className="w-3.5 h-3.5 text-[#0866FF]" />
                      <span>{mode === 'pages' ? 'Page Access Control' : 'Group Roles'}</span>
                    </button>
                  </>
                )}

                {(activeEntity.creatorId === currentUser.uid || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => handleDelete(activeEntity.id)}
                    className="p-2 rounded-full bg-rose-50 dark:bg-rose-950/30 text-rose-600 cursor-pointer"
                    title="ডিলিট করুন"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {activeEntity.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300">{activeEntity.description}</p>
            )}
          </div>
        </div>

        {/* Create Post inside Page/Group */}
        <form
          onSubmit={handleCommunityPost}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-2.5"
        >
          <UserAvatar src={currentUser.photoURL} name={currentUser.displayName} size={38} />
          <input
            type="text"
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            placeholder={`${activeEntity.name}-এ কিছু পোস্ট করুন...`}
            className="flex-1 h-10 px-4 rounded-full bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none"
          />
          <button
            type="submit"
            disabled={posting || !postText.trim()}
            className="px-4 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>পোস্ট</span>
          </button>
        </form>

        {/* Community Posts */}
        {communityPosts.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
            এই {mode === 'pages' ? 'পেজে' : 'গ্রুপে'} এখনো কোনো পোস্ট নেই।
          </div>
        ) : (
          <div className="space-y-4">
            {communityPosts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                currentUser={currentUser}
                allUsers={allUsers}
                friendships={friendships}
                isAdmin={isAdmin || isCreatorOrAdmin || isMod}
                onOpenProfile={onOpenProfile}
                onToast={onToast}
              />
            ))}
          </div>
        )}

        {/* Edit Modal */}
        <Modal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          title={mode === 'pages' ? 'পেজ এডিট করুন' : 'গ্রুপ এডিট করুন'}
        >
          <form onSubmit={handleUpdate} className="space-y-3.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="নাম"
              required
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="ক্যাটাগরি"
              required
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="বিবরণ"
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <div className="space-y-2">
              <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold cursor-pointer">
                <UploadCloud className="w-4 h-4 text-[#0866FF]" />
                <span>{profileFile ? profileFile.name : 'প্রোফাইল ছবি আপলোড'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (!f) { setProfileFile(null); return; }
                    try { validateMediaFile(f); setProfileFile(f); } catch (err) {
                      setProfileFile(null);
                      onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                    }
                  }}
                />
              </label>
              <input
                type="url"
                value={profileImage}
                onChange={(e) => setProfileImage(e.target.value)}
                placeholder="অথবা প্রোফাইল ইমেজ URL"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold cursor-pointer">
                <UploadCloud className="w-4 h-4 text-[#0866FF]" />
                <span>{coverFile ? coverFile.name : 'কভার ছবি আপলোড'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (!f) { setCoverFile(null); return; }
                    try { validateMediaFile(f); setCoverFile(f); } catch (err) {
                      setCoverFile(null);
                      onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                    }
                  }}
                />
              </label>
              <input
                type="url"
                value={coverImage}
                onChange={(e) => setCoverImage(e.target.value)}
                placeholder="অথবা কভার ইমেজ URL"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            {uploadProgress > 0 && uploadProgress < 100 && (
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div className="h-full bg-[#0866FF]" style={{ width: `${uploadProgress}%` }} />
              </div>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm"
            >
              {saving ? 'আপডেট হচ্ছে...' : 'পরিবর্তন সেভ করুন'}
            </button>
          </form>
        </Modal>

        {/* Page Access Control (Pages Only) / Group Roles Modal */}
        <Modal
          open={rolesOpen}
          onClose={() => {
            setRolesOpen(false);
            setTransferTarget(null);
          }}
          title={mode === 'pages' ? 'Page Access Control (Pages Only)' : 'Group Roles'}
          maxWidth="max-w-xl"
        >
          {mode === 'pages' && selectedPage ? (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Page Owner: {selectedPage.creatorName}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Manage Admins, Editors, and Moderators strictly for this Page (not personal profiles).
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#0866FF]/10 text-[#0866FF] font-bold">
                  {selectedPage.admins.length}A · {(selectedPage.editors || []).length}E · {selectedPage.moderators.length}M
                </span>
              </div>

              {/* Current Assigned Team */}
              <div className="space-y-1.5">
                <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500">
                  Current Page Team
                </div>
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-800 px-3">
                  {Array.from(
                    new Set([
                      selectedPage.creatorId,
                      ...selectedPage.admins,
                      ...(selectedPage.editors || []),
                      ...selectedPage.moderators,
                    ])
                  ).map((uid) => {
                    const member = allUsers.find((u) => u.uid === uid);
                    const isOwner = uid === selectedPage.creatorId;
                    const isAdm = selectedPage.admins.includes(uid);
                    const isEd = (selectedPage.editors || []).includes(uid);
                    const isModRole = selectedPage.moderators.includes(uid);
                    return (
                      <div key={uid} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <UserAvatar
                            src={member?.photoURL}
                            name={member?.displayName || uid}
                            size={30}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold truncate">
                              {member?.displayName || uid}
                              {isOwner && (
                                <span className="ml-1.5 text-[10px] font-bold text-amber-600">
                                  Owner
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono truncate">
                              {uid}
                            </div>
                          </div>
                        </div>
                        {!isOwner && (
                          <div className="flex flex-wrap items-center gap-1">
                            {isAdm && (
                              <button
                                type="button"
                                onClick={() => handleRoleToggle(uid, 'admins', false)}
                                className="px-2 py-0.5 rounded-full bg-[#0866FF] text-white font-semibold cursor-pointer"
                              >
                                Admin ×
                              </button>
                            )}
                            {isEd && (
                              <button
                                type="button"
                                onClick={() => handleRoleToggle(uid, 'editors', false)}
                                className="px-2 py-0.5 rounded-full bg-indigo-600 text-white font-semibold cursor-pointer"
                              >
                                Editor ×
                              </button>
                            )}
                            {isModRole && (
                              <button
                                type="button"
                                onClick={() => handleRoleToggle(uid, 'moderators', false)}
                                className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-semibold cursor-pointer"
                              >
                                Moderator ×
                              </button>
                            )}
                            {(selectedPage.creatorId === currentUser.uid || isAdmin) && member && (
                              <button
                                type="button"
                                onClick={() => setTransferTarget(member)}
                                className="px-2 py-0.5 rounded-full border border-amber-400 text-amber-600 font-semibold cursor-pointer"
                              >
                                Transfer Ownership
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add from Friends or Search by Name / ID / URL */}
              <div className="space-y-2.5 pt-1">
                <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500">
                  Add Page Access
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAccessPickerTab('friends')}
                    className={`px-3 py-1.5 rounded-full font-bold cursor-pointer ${
                      accessPickerTab === 'friends'
                        ? 'bg-[#0866FF] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    1. From Friends ({acceptedFriends.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessPickerTab('search')}
                    className={`px-3 py-1.5 rounded-full font-bold cursor-pointer ${
                      accessPickerTab === 'search'
                        ? 'bg-[#0866FF] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    2. Name / Profile ID / URL
                  </button>
                </div>

                {accessPickerTab === 'search' && (
                  <input
                    type="search"
                    value={roleSearch}
                    onChange={(e) => setRoleSearch(e.target.value)}
                    placeholder="Search by Profile Name, paste Profile ID, or /profile/... URL"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                )}

                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {(() => {
                    const sourceList =
                      accessPickerTab === 'friends' ? acceptedFriends : allUsers;
                    const qRaw = roleSearch.trim();
                    const extractedId = extractProfileId(qRaw).toLowerCase();
                    const qLower = qRaw.toLowerCase();
                    const filtered = sourceList.filter((u) => {
                      if (u.uid === selectedPage.creatorId) return false;
                      if (accessPickerTab === 'friends') return true;
                      if (!qRaw) return true;
                      return (
                        u.displayName.toLowerCase().includes(qLower) ||
                        (u.username || '').toLowerCase().includes(qLower) ||
                        u.uid.toLowerCase() === extractedId ||
                        u.uid.toLowerCase().includes(extractedId)
                      );
                    });
                    if (filtered.length === 0) {
                      return (
                        <p className="py-5 text-center text-slate-500">
                          {accessPickerTab === 'friends'
                            ? 'No accepted friends found. Switch to "Name / Profile ID / URL" to invite anyone else.'
                            : 'No matching user found.'}
                        </p>
                      );
                    }
                    return filtered.map((u) => {
                      const isAdm = selectedPage.admins.includes(u.uid);
                      const isEd = (selectedPage.editors || []).includes(u.uid);
                      const isM = selectedPage.moderators.includes(u.uid);
                      return (
                        <div key={u.uid} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar src={u.photoURL} name={u.displayName} size={32} />
                            <div className="min-w-0">
                              <div className="font-semibold truncate">{u.displayName}</div>
                              <div className="text-[10px] text-slate-400 font-mono truncate">
                                @{u.username || u.uid.slice(0, 8)}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRoleToggle(u.uid, 'admins', !isAdm)}
                              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                                isAdm
                                  ? 'bg-[#0866FF] text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {isAdm ? 'Admin ✓' : 'Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRoleToggle(u.uid, 'editors', !isEd)}
                              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                                isEd
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {isEd ? 'Editor ✓' : 'Editor'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRoleToggle(u.uid, 'moderators', !isM)}
                              className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer ${
                                isM
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {isM ? 'Mod ✓' : 'Moderator'}
                            </button>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Ownership Transfer Confirmation Banner */}
              {transferTarget && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 p-3 space-y-2">
                  <div className="font-bold text-amber-800 dark:text-amber-200">
                    Confirm Ownership Transfer to {transferTarget.displayName}?
                  </div>
                  <p className="text-[11px] text-amber-700 dark:text-amber-300">
                    They will become the primary Owner of "{selectedPage.name}" and be granted full Admin control.
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setTransferTarget(null)}
                      className="px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={transferring}
                      onClick={() => void handleTransferOwnership()}
                      className="px-3.5 py-1.5 rounded-full bg-amber-600 text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      {transferring ? 'Transferring...' : 'Confirm Transfer'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <input
                type="search"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder="Search users..."
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {allUsers
                  .filter(
                    (u) =>
                      u.uid !== activeEntity.creatorId &&
                      u.displayName.toLowerCase().includes(roleSearch.trim().toLowerCase())
                  )
                  .map((u) => {
                    const isAdm = activeEntity.admins.includes(u.uid);
                    const isM = activeEntity.moderators.includes(u.uid);
                    return (
                      <div key={u.uid} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar src={u.photoURL} name={u.displayName} size={34} />
                          <span className="text-sm font-semibold truncate">{u.displayName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRoleToggle(u.uid, 'admins', !isAdm)}
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                              isAdm
                                ? 'bg-[#0866FF] text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {isAdm ? 'Admin ✓' : 'Make Admin'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoleToggle(u.uid, 'moderators', !isM)}
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                              isM
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {isM ? 'Moderator ✓' : 'Moderator'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  // List View for Pages or Groups
  const items = mode === 'pages' ? pages : groups;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center">
            {mode === 'pages' ? <Flag className="w-5 h-5" /> : <Users className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {mode === 'pages' ? 'পেজসমূহ (Pages)' : 'গ্রুপসমূহ (Groups)'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'pages'
                ? 'ব্র্যান্ড, ক্রিয়েটর ও ব্যবসার জন্য পাবলিক পেজ'
                : 'আড্ডা ও কমিউনিটি আলোচনার জন্য গ্রুপ'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setCreateOpen(true);
          }}
          className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#0756D6] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{mode === 'pages' ? 'নতুন পেজ' : 'নতুন গ্রুপ'}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center">
          <p className="text-sm text-slate-500 mb-3">
            এখনো কোনো {mode === 'pages' ? 'পেজ' : 'গ্রুপ'} তৈরি করা হয়নি।
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-5 py-2 rounded-full bg-[#0866FF] text-white text-sm font-semibold"
          >
            প্রথম {mode === 'pages' ? 'পেজ' : 'গ্রুপ'} তৈরি করুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="h-24 bg-gradient-to-r from-[#0866FF]/80 to-sky-500">
                  {item.coverImage && (
                    <img
                      src={item.coverImage}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-3 -mt-9 mb-2">
                    <UserAvatar
                      src={item.profileImage}
                      name={item.name}
                      size={52}
                      className="ring-3 ring-white dark:ring-slate-900 bg-white"
                    />
                    <div className="pt-5 min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate flex items-center gap-1">
                        <span>{item.name}</span>
                        {'isVerified' in item && item.isVerified && (
                          <CategoryVerifiedBadge
                            badgeType={('badgeType' in item ? item.badgeType : undefined) || 'blue'}
                            size={14}
                          />
                        )}
                      </h3>
                      <div className="text-xs text-slate-500 truncate">
                        {item.category} ·{' '}
                        {mode === 'pages'
                          ? `${(item as PageItem).followersCount || 0} ফলোয়ার`
                          : `${(item as GroupItem).membersCount || (item as GroupItem).members.length || 0} সদস্য`}
                      </div>
                    </div>
                  </div>
                  {item.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>
              </div>
              <div className="px-4 pb-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectId(item.id)}
                  className="flex-1 h-9 rounded-full bg-[#0866FF]/10 text-[#0866FF] text-xs font-bold hover:bg-[#0866FF]/20 cursor-pointer"
                >
                  প্রবেশ করুন
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={mode === 'pages' ? 'নতুন পেজ তৈরি করুন' : 'নতুন গ্রুপ তৈরি করুন'}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={mode === 'pages' ? 'পেজের নাম' : 'গ্রুপের নাম'}
            required
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="ক্যাটাগরি (যেমন: প্রযুক্তি, শিক্ষা, ব্যবসা)"
            required
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="বিবরণ লিখুন..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="space-y-2">
            <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold cursor-pointer">
              <UploadCloud className="w-4 h-4 text-[#0866FF]" />
              <span>{profileFile ? profileFile.name : 'প্রোফাইল ছবি আপলোড (ঐচ্ছিক)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (!f) { setProfileFile(null); return; }
                  try { validateMediaFile(f); setProfileFile(f); } catch (err) {
                    setProfileFile(null);
                    onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                  }
                }}
              />
            </label>
            <input
              type="url"
              value={profileImage}
              onChange={(e) => setProfileImage(e.target.value)}
              placeholder="অথবা প্রোফাইল ইমেজ URL (ঐচ্ছিক)"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold cursor-pointer">
              <UploadCloud className="w-4 h-4 text-[#0866FF]" />
              <span>{coverFile ? coverFile.name : 'কভার ছবি আপলোড (ঐচ্ছিক)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (!f) { setCoverFile(null); return; }
                  try { validateMediaFile(f); setCoverFile(f); } catch (err) {
                    setCoverFile(null);
                    onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                  }
                }}
              />
            </label>
            <input
              type="url"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="অথবা কভার ইমেজ URL (ঐচ্ছিক)"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          {uploadProgress > 0 && uploadProgress < 100 && (
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div className="h-full bg-[#0866FF]" style={{ width: `${uploadProgress}%` }} />
            </div>
          )}
          {mode === 'groups' && (
            <select
              value={groupPrivacy}
              onChange={(e) => setGroupPrivacy(e.target.value as 'public' | 'private')}
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="public">পাবলিক গ্রুপ</option>
              <option value="private">প্রাইভেট গ্রুপ</option>
            </select>
          )}
          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm flex items-center justify-center gap-2"
          >
            <UserPlus className="w-4 h-4" />
            <span>{saving ? 'তৈরি হচ্ছে...' : 'তৈরি করুন'}</span>
          </button>
        </form>
      </Modal>
    </div>
  );
}
