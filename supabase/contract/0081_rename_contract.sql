-- 0081: the schema takes the plain names, release 2 of 2 (the contract).
--
-- NOT A MIGRATION YET. This file waits outside supabase/migrations until
-- the app on the new names (the release that carries 0079 and 0080) is deployed to
-- production. Then it moves to supabase/migrations/0081_rename_contract.sql
-- in a release of its own (CLAUDE.md, Data is real 5: contract in a later
-- release, never with the code that stops using the old objects).
--
-- It drops only what 0079's compatibility block made for the app 0079
-- replaced: the functions under their old names, the overloads that carry
-- _compat_0079, the <helper>_0079 copies, the old table names as views,
-- the private.<table>_0079 views with old columns, and the old type names
-- as domains. No table, column or row is touched.
--
-- Rehearsed: a database built from 0001-0079 with this applied leaves no
-- name with pool, splash, ripple or lane in public, private or analytics,
-- the generated types equal lib/database.types.ts, and the whole suite
-- passes against it.
--
-- Destructive DDL, approved by Yoonji in the session:
--   "I approve renaming pools→groups, splashes→pages, ripples→notes,
--   lanes→categories and dropping the compatibility views in the contract
--   release."
--   (Given in the session on 2026-12-02 for 0079 and this contract.)

-- old functions first: their signatures name the old types
drop function public.admin_pools();
drop function public.admin_pool_people(p_pool uuid);
drop function public.admin_pool_events(p_pool uuid);
drop function public.ripple_author(rid uuid);
drop function public.record_ripple_view(rid uuid);
drop function public.can_see_ripple(rid uuid);
drop function public.ripple_span(started timestamp with time zone, ended timestamp with time zone);
drop function public.ripple_is_locked(rid uuid);
drop function public.shares_pool(other uuid);
drop function public.splash_owner(sid uuid);
drop function public.splash_in_my_pools(sid uuid);
drop function public.splash_writable(sid uuid);
drop function public.ripple_in_my_pools(rid uuid);
drop function public.lane_is_mine_in(plid uuid);
drop function public._invite_pool(p_token text);
drop function public._splash_lane(sid uuid);
drop function public.set_lane_links(p_pool uuid, p_links jsonb);
drop function public.leave_pool(p_pool uuid, p_keep boolean);
drop function public.delete_joint_splash(p_splash uuid);
drop function public.create_own_pool_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date);
drop function public.rename_pool(p_pool uuid, p_name text);
drop function public.create_pool(p_name text, p_kind pool_kind, p_lanes jsonb, p_include_history boolean);
drop function public.delete_pool(p_pool uuid);
drop function public.is_pool_creator(object_name text);
drop function public.splash_to_mine(p_splash uuid, p_my_lane uuid, p_place_on uuid);
drop function public.visible_pool_photos(pids uuid[]);
drop function public.set_pool_photo(p_pool uuid, p_on boolean);
drop function public.splash_in_pool(sid uuid, pid uuid);
drop function public.move_pool_splash(p_splash uuid, p_pool_lane uuid);
drop function public._ripple_pools(rid uuid);
drop function public.ripple_replies_for(p_ripples uuid[]);
drop function public.set_splash_lane(p_splash uuid, p_my_lane uuid, p_place_on uuid);
drop function public._settle_lane_default(cid uuid, pid uuid);
drop function public._home_lane_for(sid uuid, uid uuid);
drop function public._joint_pool(sid uuid);
drop function public.transfer_pool_owner(p_pool uuid, p_to uuid);
drop function public.set_pool_invite_all(p_pool uuid, p_on boolean);
drop function public._teardown_pool(p_pool uuid);
drop function public.create_together_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean);
drop function public.splash_to_together(p_splash uuid, p_pool_lane uuid, p_invite_all boolean);
drop function public.ripple_writable(sid uuid, tp uuid);
drop function public.my_thread_ripples();
drop function public.set_pool_on_home(p_pool uuid, p_on boolean);
drop function public.my_left_pool_ripples();
drop function public._settle_pool_owner(pid uuid);
drop function public._pool_heir(pid uuid, leaving uuid);
drop function public.remove_pool_member(p_pool uuid, p_user uuid);
drop function public.pool_creator_is_me(pid uuid);
drop function private.response_ripple_pools();
drop function private.response_ripples();
drop function private.ripples_on_my_records();
drop function private.pool_splash_pairs();
drop function private.my_pools_joint_splashes();
drop function private.my_pools();
drop function public._notification_pool(rid uuid, actor uuid, recipient uuid);
drop function private.my_splashes();
drop function private.my_ripples();
drop function private.my_owned_pools();
drop function private.locked_ripples();
drop function private.pool_splashes();
drop function private.pool_ripples();
drop function public.set_pool_theme(p_pool uuid, p_theme text);
drop function public.is_pool_member_object(object_name text);
drop function public.set_pool_theme(p_pool uuid, p_theme text, p_mode text);
drop function public.join_pool(p_token text, p_links jsonb, p_include_history boolean);
drop function public.ripple_replies_in(p_ripples uuid[]);
drop function public.ripple_reply_quotes_in(p_ripples uuid[]);
drop function public.create_invite(p_pool uuid, _compat_0079 boolean);
drop function public.add_reply(p_ripple uuid, p_body text, p_id uuid, _compat_0079 boolean);
drop function public.add_joint_invitees(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean);
drop function public.joint_together(p_splashes uuid[], _compat_0079 boolean);
drop function public.placement_together(p_splashes uuid[], _compat_0079 boolean);
drop function public.set_placement_together(p_splash uuid, p_pool uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean);
drop function public.set_joint_together(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean);
drop function public.set_board_layout(p_splash uuid, p_pool uuid, p_patch jsonb, p_clear text[], p_view text, _compat_0079 boolean);
drop function public.my_notification_value(p_pool uuid, p_type text, _compat_0079 boolean);
drop function public.add_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, _compat_0079 boolean);
drop function public.move_to_home(p_splash uuid, p_my_lane uuid, _compat_0079 boolean);
drop function public.add_quoted_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, p_quote text, p_quote_at integer, _compat_0079 boolean);
drop function public.mark_seen(p_splashes uuid[], p_pools uuid[], p_read boolean, _compat_0079 boolean);
drop function public._require_member_0079(pid uuid);
drop function public._require_only_mine_0079(sid uuid, uid uuid);
drop function public._place_on_0079(sid uuid, uid uuid, cid uuid, plid uuid);
drop function public._set_links_0079(pid uuid, uid uuid, p_links jsonb);
drop function public._require_owner_0079(pid uuid);
drop function public._detach_thread_0079(sid uuid, pid uuid, made jsonb);
drop function public._notification_value_0079(uid uuid, pid uuid, p_type text);
drop function private.response_writers_0079();
drop function private.companions_0079();
drop function private.visible_placements_0079();
drop function public._notify_new_post_0079(p_splash uuid, p_pool uuid);
drop function public._response_thread_0079(rid uuid, uid uuid, wanted uuid);
drop function private.visible_members_0079();
drop function public._leave_member_0079(pid uuid, uid uuid, keep boolean);
drop function public._leave_placeholder_0079(rid uuid, target uuid, pid uuid, owner uuid);
drop function public._answered_by_others_0079(rid uuid, pid uuid, owner uuid);
drop function public._hand_over_thread_0079(p_splash uuid, p_pool uuid);
drop function public._leave_thread_placeholder_0079(rid uuid, owner uuid);

-- old tables as views, and the old columns the old bodies read
drop view public.pools;
drop view public.ripple_audience;
drop view public.ripple_views;
drop view public.ripples;
drop view public.pool_lanes;
drop view public.pool_members;
drop view public.pool_invites;
drop view public.splash_placements;
drop view public.splash_origins;
drop view public.lane_mappings;
drop view public.splashes;
drop view public.ripple_reactions;
drop view public.ripple_replies;
drop view public.pool_notification_defaults;
drop view public.member_pool_settings;
drop view public.pool_removed_members;
drop view public.splash_seen;
drop view public.pool_seen;
drop view private.sessions_0079;
drop view private.profiles_0079;
drop view private.joint_invitees_0079;
drop view private.board_layouts_0079;
drop view private.member_notification_prefs_0079;
drop view private.notifications_0079;
drop view private.home_filing_0079;
drop view private.invite_opens_0079;

-- old type names
drop domain public.ripple_mode;
drop domain public.splash_type;
drop domain public.pool_kind;
drop domain public.pool_visibility;

notify pgrst, 'reload schema';
