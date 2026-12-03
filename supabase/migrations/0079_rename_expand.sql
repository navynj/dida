-- 0079: the schema takes the plain names (2026-12-02), release 1 of 2.
--
--   pool    -> group      pools -> groups, pool_id -> group_id, pool_* -> group_*
--   splash  -> page       splashes -> pages, splash_id -> page_id
--   ripple  -> note       ripples -> notes, ripple_id -> note_id
--   lane    -> category   lane_id -> category_id, pool_lanes -> group_categories,
--                         lane_mappings -> category_mappings
--   ripples.note -> notes.body (a notes.note would read as itself)
--
-- Every table, column, enum type, constraint, index, trigger, policy, view
-- and function name that carries one of the four words, and every function
-- body, policy expression and analytics view that refers to one. Unchanged:
-- storage bucket ids (ripple-media, pool-photos: renaming one moves every
-- object and every stored path), enum values (data, e.g. audience_target
-- 'pool'), and words inside error messages and other prose strings.
-- A bare local named pool becomes the_group: group is reserved.
--
-- Generated from the catalog of a database built from 0001-0078, then
-- checked with plpgsql_check and with every SQL function recreated under
-- check_function_bodies. Function bodies are not checked while this runs
-- (check_function_bodies off below) because they refer to one another.
--
-- Expand (CLAUDE.md, Data is real 5): the app in production keeps running
-- on its old names through the compatibility block at the end:
--   - old enum type names as domains over the new types;
--   - each renamed table as a security_invoker view under its old name,
--     with its old column names (writable: simple views);
--   - each renamed function under its old name, with its old body;
--   - a function that keeps its name but renames an argument (create_invite,
--     add_reply, mark_seen, ...) as an overload with its old arguments and
--     its old body, told apart by one extra defaulted argument,
--     _compat_0079, which PostgREST never sends;
--   - inside those old bodies, the tables that kept their name but renamed
--     a column (home_filing, joint_invitees, notifications, ...) are read
--     through private.<table>_0079 views with the old columns, and the
--     internal helpers whose body changed through <helper>_0079 copies.
-- The contract (0080) drops all of it once the renamed app is deployed.
-- Not covered, because only their results change and PostgREST could not
-- tell an old call from a new one: invite_preview, the account deletion
-- pair and the admin_* functions below; and the app reading a renamed
-- column straight from a table that kept its name. Those fail between this
-- migration and the deploy that follows it in the pipeline (minutes):
--   public.account_deletion_preview
--   public.admin_app_opens
--   public.admin_invite_link_visits
--   public.admin_notifications
--   public.admin_user_events
--   public.admin_user_records
--   public.delete_my_account
--   public.invite_preview
--
-- Destructive DDL, approved by Yoonji in the session:
--   "I approve renaming pools→groups, splashes→pages, ripples→notes,
--   lanes→categories and dropping the compatibility views in the contract
--   release."
--   (Given in the session on 2026-12-02; pool's new name was chosen as
--   group after considering diary, circle, crew, huddle and club.)

set check_function_bodies = off;


-- analytics views: recreated below over the renamed tables
drop view analytics.open_permissions;
drop view analytics.push_status;
drop view analytics.user_records;
drop view analytics.user_events;
drop view analytics.home_splashes;
drop view analytics.invite_link_visits;
drop view analytics.app_open_kinds;
drop view analytics.notification_outcomes;
drop view analytics.pool_people;
drop view analytics.pool_events;
drop view analytics.ripple_pools;
drop view analytics.splash_pools;
drop view analytics.locked_ripples;

-- policies whose name or expression changes
drop policy "ripples are inserted by their author" on public."ripples";
drop policy "ripples are updated by their author" on public."ripples";
drop policy "ripples are deleted by their author" on public."ripples";
drop policy "audience rows belong to the ripple's author" on public."ripple_audience";
drop policy "pool lanes are added by current members" on public."pool_lanes";
drop policy "lane mappings belong to their owner" on public."lane_mappings";
drop policy "ripple media is written by its owner" on storage."objects";
drop policy "pool lanes are edited by current members" on public."pool_lanes";
drop policy "ripple media is replaced by its owner" on storage."objects";
drop policy "ripple media is deleted by its owner" on storage."objects";
drop policy "ripple media is listed by its owner" on storage."objects";
drop policy "splashes belong to their owner" on public."splashes";
drop policy "lane mappings link my lane into my pool" on public."lane_mappings";
drop policy "lane mappings stay my lane in my pool" on public."lane_mappings";
drop policy "placements are made by the author in a pool they are in" on public."splash_placements";
drop policy "placements are switched by the author in a pool they are in" on public."splash_placements";
drop policy "placements are removed by the author" on public."splash_placements";
drop policy "joint splashes are edited by current members" on public."splashes";
drop policy "origins are removed by the splash's owner" on public."splash_origins";
drop policy "ripples are readable by their author" on public."ripples";
drop policy "a pool photo is written by the pool's creator" on storage."objects";
drop policy "a pool photo is replaced by the pool's creator" on storage."objects";
drop policy "a pool photo is removed by the pool's creator" on storage."objects";
drop policy "a pool photo is seen by the pool's creator" on storage."objects";
drop policy "pool layouts are written by current members" on public."board_layouts";
drop policy "pool layouts are changed by current members" on public."board_layouts";
drop policy "pool layouts are reset by current members" on public."board_layouts";
drop policy "home layouts are written by their person" on public."board_layouts";
drop policy "reactions are left by a reader of an unlocked ripple" on public."ripple_reactions";
drop policy "ripples are written only into writable splashes" on public."ripples";
drop policy "ripples stay in writable splashes" on public."ripples";
drop policy "pool defaults are set by the pool's creator" on public."pool_notification_defaults";
drop policy "pool defaults are changed by the pool's creator" on public."pool_notification_defaults";
drop policy "pool defaults are cleared by the pool's creator" on public."pool_notification_defaults";
drop policy "my notification prefs are set in a pool I am in" on public."member_notification_prefs";
drop policy "my notification prefs are changed in a pool I am in" on public."member_notification_prefs";
drop policy "my pool settings are mine" on public."member_pool_settings";
drop policy "a pool photo is written by a current member" on storage."objects";
drop policy "a pool photo is replaced by a current member" on storage."objects";
drop policy "a pool photo is removed by a current member" on storage."objects";
drop policy "a pool photo is seen by a current member" on storage."objects";
drop policy "filings are made into my lanes" on public."home_filing";
drop policy "filings move among my lanes" on public."home_filing";
drop policy "removed members are allowed back by the pool's owner" on public."pool_removed_members";
drop policy "pool layouts are read by current members" on public."board_layouts";
drop policy "invitees are readable by the pool's current members" on public."joint_invitees";
drop policy "placements are readable by the author and by members" on public."splash_placements";
drop policy "invites are readable by current members" on public."pool_invites";
drop policy "pool lanes are readable by current members" on public."pool_lanes";
drop policy "pool members are readable by current members" on public."pool_members";
drop policy "pool defaults are read by current members" on public."pool_notification_defaults";
drop policy "removed members are read by the pool's owner" on public."pool_removed_members";
drop policy "pools are readable by current members" on public."pools";
drop policy "profiles are readable by pool companions" on public."profiles";
drop policy "reactions are readable with their ripple" on public."ripple_reactions";
drop policy "views are readable by the ripple's author" on public."ripple_views";
drop policy "ripples are readable through my pools" on public."ripples";
drop policy "origins are readable by the splash's owner" on public."splash_origins";
drop policy "splashes are readable through my pools" on public."splashes";
drop policy "splash seen marks are their owner's" on public."splash_seen";
drop policy "pool seen marks are their owner's" on public."pool_seen";

-- functions whose argument or result names change: recreated below
drop function public.admin_pools();
drop function public.admin_pool_people(p_pool uuid);
drop function public.admin_pool_events(p_pool uuid);
drop function public.admin_app_opens(p_users uuid[]);
drop function public.set_lane_links(p_pool uuid, p_links jsonb);
drop function public.create_invite(p_pool uuid);
drop function public.invite_preview(p_token text);
drop function public.leave_pool(p_pool uuid, p_keep boolean);
drop function public.delete_joint_splash(p_splash uuid);
drop function public.create_own_pool_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date);
drop function public.rename_pool(p_pool uuid, p_name text);
drop function public.create_pool(p_name text, p_kind pool_kind, p_lanes jsonb, p_include_history boolean);
drop function public.delete_pool(p_pool uuid);
drop function public.splash_to_mine(p_splash uuid, p_my_lane uuid, p_place_on uuid);
drop function public.set_pool_photo(p_pool uuid, p_on boolean);
drop function public.move_pool_splash(p_splash uuid, p_pool_lane uuid);
drop function public.add_reply(p_ripple uuid, p_body text, p_id uuid);
drop function public.ripple_replies_for(p_ripples uuid[]);
drop function public.set_splash_lane(p_splash uuid, p_my_lane uuid, p_place_on uuid);
drop function public.add_joint_invitees(p_splash uuid, p_users uuid[], p_everyone boolean);
drop function public.transfer_pool_owner(p_pool uuid, p_to uuid);
drop function public.set_pool_invite_all(p_pool uuid, p_on boolean);
drop function public.joint_together(p_splashes uuid[]);
drop function public._teardown_pool(p_pool uuid);
drop function public.admin_notifications();
drop function public.admin_invite_link_visits();
drop function public.create_together_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean);
drop function public.splash_to_together(p_splash uuid, p_pool_lane uuid, p_invite_all boolean);
drop function public.admin_user_events(p_user uuid);
drop function public.admin_user_records(p_user uuid);
drop function public.placement_together(p_splashes uuid[]);
drop function public.set_placement_together(p_splash uuid, p_pool uuid, p_users uuid[], p_everyone boolean);
drop function public.my_thread_ripples();
drop function public.set_pool_on_home(p_pool uuid, p_on boolean);
drop function public.my_left_pool_ripples();
drop function public.set_joint_together(p_splash uuid, p_users uuid[], p_everyone boolean);
drop function public.remove_pool_member(p_pool uuid, p_user uuid);
drop function public.set_board_layout(p_splash uuid, p_pool uuid, p_patch jsonb, p_clear text[], p_view text);
drop function private.response_ripple_pools();
drop function private.response_writers();
drop function private.pool_splash_pairs();
drop function private.visible_placements();
drop function public._notify_new_post(p_splash uuid, p_pool uuid);
drop function public.my_notification_value(p_pool uuid, p_type text);
drop function private.visible_members();
drop function public.add_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid);
drop function public.move_to_home(p_splash uuid, p_my_lane uuid);
drop function public.set_pool_theme(p_pool uuid, p_theme text);
drop function public._hand_over_thread(p_splash uuid, p_pool uuid);
drop function public.set_pool_theme(p_pool uuid, p_theme text, p_mode text);
drop function public.ripple_replies_in(p_ripples uuid[]);
drop function public.add_quoted_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, p_quote text, p_quote_at integer);
drop function public.ripple_reply_quotes_in(p_ripples uuid[]);
drop function public.mark_seen(p_splashes uuid[], p_pools uuid[], p_read boolean);

-- functions kept by oid (triggers, constraints): renamed now, bodies replaced below
alter function public.ripple_author(rid uuid) rename to note_author;
alter function public.record_ripple_view(rid uuid) rename to record_note_view;
alter function public.can_see_ripple(rid uuid) rename to can_see_note;
alter function public.set_ripple_started_at() rename to set_note_started_at;
alter function public.ripple_span(started timestamp with time zone, ended timestamp with time zone) rename to note_span;
alter function public.check_inner_ripple() rename to check_inner_note;
alter function public.ripple_is_locked(rid uuid) rename to note_is_locked;
alter function public.shares_pool(other uuid) rename to shares_group;
alter function public.splash_owner(sid uuid) rename to page_owner;
alter function public.splash_in_my_pools(sid uuid) rename to page_in_my_groups;
alter function public.splash_writable(sid uuid) rename to page_writable;
alter function public.hold_joint_splash() rename to hold_joint_page;
alter function public.ripple_in_my_pools(rid uuid) rename to note_in_my_groups;
alter function public.lane_is_mine_in(plid uuid) rename to category_is_mine_in;
alter function public._invite_pool(p_token text) rename to _invite_group;
alter function public._splash_lane(sid uuid) rename to _page_category;
alter function public.hold_own_pool() rename to hold_own_group;
alter function public.check_own_pool_placed() rename to check_own_group_placed;
alter function public.refresh_pool_origin() rename to refresh_group_origin;
alter function public.refresh_pool_lane_origin() rename to refresh_group_category_origin;
alter function public.hold_own_pool_placement() rename to hold_own_group_placement;
alter function public.is_pool_creator(object_name text) rename to is_group_creator;
alter function public.visible_pool_photos(pids uuid[]) rename to visible_group_photos;
alter function public.splash_in_pool(sid uuid, pid uuid) rename to page_in_group;
alter function public.settle_splash_range() rename to settle_page_range;
alter function public.hold_ripple_inheritance() rename to hold_note_inheritance;
alter function public._ripple_pools(rid uuid) rename to _note_groups;
alter function public.hold_dated_ripples() rename to hold_dated_notes;
alter function public._settle_lane_default(cid uuid, pid uuid) rename to _settle_category_default;
alter function public.keep_lane_default() rename to keep_category_default;
alter function public._home_lane_for(sid uuid, uid uuid) rename to _home_category_for;
alter function public._joint_pool(sid uuid) rename to _joint_group;
alter function public.hold_ripple_thread() rename to hold_note_thread;
alter function public.ripple_writable(sid uuid, tp uuid) rename to note_writable;
alter function public._settle_pool_owner(pid uuid) rename to _settle_group_owner;
alter function public._pool_heir(pid uuid, leaving uuid) rename to _group_heir;
alter function public.pool_creator_is_me(pid uuid) rename to group_creator_is_me;
alter function private.response_ripples() rename to response_notes;
alter function private.ripples_on_my_records() rename to notes_on_my_records;
alter function private.my_pools_joint_splashes() rename to my_groups_joint_pages;
alter function private.my_pools() rename to my_groups;
alter function public._notification_pool(rid uuid, actor uuid, recipient uuid) rename to _notification_group;
alter function private.my_splashes() rename to my_pages;
alter function private.my_ripples() rename to my_notes;
alter function private.my_owned_pools() rename to my_owned_groups;
alter function public.close_pool_threads() rename to close_group_threads;
alter function private.locked_ripples() rename to locked_notes;
alter function private.pool_splashes() rename to group_pages;
alter function private.pool_ripples() rename to group_notes;
alter function public.is_pool_member_object(object_name text) rename to is_group_member_object;
alter function public.join_pool(p_token text, p_links jsonb, p_include_history boolean) rename to join_group;

-- types
alter type public.ripple_mode rename to note_mode;
alter type public.splash_type rename to page_type;
alter type public.pool_kind rename to group_kind;
alter type public.pool_visibility rename to group_visibility;

-- columns
alter table public.pools rename column born_from_splash to born_from_page;
alter table public.ripple_audience rename column ripple_id to note_id;
alter table public.ripple_audience rename column pool_id to group_id;
alter table public.ripple_views rename column ripple_id to note_id;
alter table public.ripples rename column note to body;
alter table public.ripples rename column parent_ripple_id to parent_note_id;
alter table public.ripples rename column splash_id to page_id;
alter table public.ripples rename column thread_pool_id to thread_group_id;
alter table public.sessions rename column lane_id to category_id;
alter table public.profiles rename column welcome_splash_created to welcome_page_created;
alter table public.pool_lanes rename column pool_id to group_id;
alter table public.pool_members rename column pool_id to group_id;
alter table public.pool_invites rename column pool_id to group_id;
alter table public.splash_placements rename column splash_id to page_id;
alter table public.splash_placements rename column pool_id to group_id;
alter table public.splash_placements rename column pool_lane_id to group_category_id;
alter table public.splash_placements rename column origin_pool_name to origin_group_name;
alter table public.splash_placements rename column origin_pool_lane_name to origin_group_category_name;
alter table public.splash_placements rename column origin_pool_lane_icon to origin_group_category_icon;
alter table public.splash_origins rename column splash_id to page_id;
alter table public.splash_origins rename column pool_name to group_name;
alter table public.splash_origins rename column pool_lane_name to group_category_name;
alter table public.splash_origins rename column pool_lane_icon to group_category_icon;
alter table public.lane_mappings rename column pool_lane_id to group_category_id;
alter table public.lane_mappings rename column pool_id to group_id;
alter table public.splashes rename column pool_id to group_id;
alter table public.splashes rename column declared_lane_id to declared_category_id;
alter table public.splashes rename column pool_lane_id to group_category_id;
alter table public.splashes rename column own_pool_id to own_group_id;
alter table public.joint_invitees rename column splash_id to page_id;
alter table public.joint_invitees rename column pool_id to group_id;
alter table public.board_layouts rename column splash_id to page_id;
alter table public.board_layouts rename column pool_id to group_id;
alter table public.ripple_reactions rename column ripple_id to note_id;
alter table public.ripple_reactions rename column thread_pool_id to thread_group_id;
alter table public.ripple_replies rename column ripple_id to note_id;
alter table public.ripple_replies rename column thread_pool_id to thread_group_id;
alter table public.pool_notification_defaults rename column pool_id to group_id;
alter table public.member_notification_prefs rename column pool_id to group_id;
alter table public.notifications rename column pool_id to group_id;
alter table public.notifications rename column splash_id to page_id;
alter table public.notifications rename column ripple_id to note_id;
alter table public.home_filing rename column splash_id to page_id;
alter table public.home_filing rename column my_lane_id to my_category_id;
alter table public.member_pool_settings rename column pool_id to group_id;
alter table public.pool_removed_members rename column pool_id to group_id;
alter table public.invite_opens rename column pool_id to group_id;
alter table public.splash_seen rename column splash_id to page_id;
alter table public.pool_seen rename column pool_id to group_id;

-- tables
alter table public.pools rename to groups;
alter table public.ripple_audience rename to note_audience;
alter table public.ripple_views rename to note_views;
alter table public.ripples rename to notes;
alter table public.pool_lanes rename to group_categories;
alter table public.pool_members rename to group_members;
alter table public.pool_invites rename to group_invites;
alter table public.splash_placements rename to page_placements;
alter table public.splash_origins rename to page_origins;
alter table public.lane_mappings rename to category_mappings;
alter table public.splashes rename to pages;
alter table public.ripple_reactions rename to note_reactions;
alter table public.ripple_replies rename to note_replies;
alter table public.pool_notification_defaults rename to group_notification_defaults;
alter table public.member_pool_settings rename to member_group_settings;
alter table public.pool_removed_members rename to group_removed_members;
alter table public.splash_seen rename to page_seen;
alter table public.pool_seen rename to group_seen;

-- constraints, indexes, triggers
alter table public.invite_opens rename constraint invite_opens_pool_id_fkey to invite_opens_group_id_fkey;
alter table public.group_categories rename constraint pool_lanes_pool_id_fkey to group_categories_group_id_fkey;
alter table public.groups rename constraint pools_pkey to groups_pkey;
alter table public.groups rename constraint pools_invite_code_key to groups_invite_code_key;
alter table public.group_members rename constraint pool_members_pkey to group_members_pkey;
alter table public.group_members rename constraint pool_members_pool_id_fkey to group_members_group_id_fkey;
alter table public.group_members rename constraint pool_members_user_id_fkey to group_members_user_id_fkey;
alter table public.group_categories rename constraint pool_lanes_pkey to group_categories_pkey;
alter table public.pages rename constraint splashes_prompt_present to pages_prompt_present;
alter table public.pages rename constraint splashes_pkey to pages_pkey;
alter table public.pages rename constraint splashes_pool_id_fkey to pages_group_id_fkey;
alter table public.pages rename constraint splashes_created_by_fkey to pages_created_by_fkey;
alter table public.groups rename constraint pools_born_from_splash_fkey to groups_born_from_page_fkey;
alter table public.category_mappings rename constraint lane_mappings_pkey to category_mappings_pkey;
alter table public.category_mappings rename constraint lane_mappings_my_category_id_pool_lane_id_key to category_mappings_my_category_id_group_category_id_key;
alter table public.category_mappings rename constraint lane_mappings_user_id_fkey to category_mappings_user_id_fkey;
alter table public.category_mappings rename constraint lane_mappings_my_category_id_fkey to category_mappings_my_category_id_fkey;
alter table public.category_mappings rename constraint lane_mappings_pool_lane_id_fkey to category_mappings_group_category_id_fkey;
alter table public.notes rename constraint ripples_pkey to notes_pkey;
alter table public.notes rename constraint ripples_author_id_fkey to notes_author_id_fkey;
alter table public.note_audience rename constraint ripple_audience_target_shape to note_audience_target_shape;
alter table public.note_audience rename constraint ripple_audience_ripple_id_fkey to note_audience_note_id_fkey;
alter table public.note_audience rename constraint ripple_audience_list_id_fkey to note_audience_list_id_fkey;
alter table public.note_audience rename constraint ripple_audience_pool_id_fkey to note_audience_group_id_fkey;
alter table public.note_views rename constraint ripple_views_pkey to note_views_pkey;
alter table public.note_views rename constraint ripple_views_ripple_id_fkey to note_views_note_id_fkey;
alter table public.note_views rename constraint ripple_views_viewer_id_fkey to note_views_viewer_id_fkey;
alter table public.notes rename constraint ripples_parent_ripple_id_fkey to notes_parent_note_id_fkey;
alter table public.groups rename constraint pools_photo_shape to groups_photo_shape;
alter table public.groups rename constraint pools_photo_own to groups_photo_own;
alter table public.pages rename constraint splashes_declared_range to pages_declared_range;
alter table public.notes rename constraint ripples_time_needs_date to notes_time_needs_date;
alter table public.notes rename constraint ripples_ended_needs_date to notes_ended_needs_date;
alter table public.sessions rename constraint sessions_lane_id_fkey to sessions_category_id_fkey;
alter table public.pages rename constraint splashes_session_id_fkey to pages_session_id_fkey;
alter table public.notes rename constraint ripples_splash_id_fkey to notes_page_id_fkey;
alter table public.pages rename constraint splashes_icon_short to pages_icon_short;
alter table public.groups rename constraint pools_name_present to groups_name_present;
alter table public.group_members rename constraint pool_members_leave_shape to group_members_leave_shape;
alter table public.group_categories rename constraint pool_lanes_id_pool_key to group_categories_id_group_key;
alter table public.group_categories rename constraint pool_lanes_name_present to group_categories_name_present;
alter table public.group_categories rename constraint pool_lanes_icon_short to group_categories_icon_short;
alter table public.group_categories rename constraint pool_lanes_description_short to group_categories_description_short;
alter table public.category_mappings rename constraint lane_mappings_pool_lane_fkey to category_mappings_group_category_fkey;
alter table public.pages rename constraint splashes_created_by_fkey1 to pages_created_by_fkey1;
alter table public.pages rename constraint splashes_pool_lane_fkey to pages_group_category_fkey;
alter table public.notifications rename constraint notifications_ripple_id_fkey to notifications_note_id_fkey;
alter table public.pages rename constraint splashes_owner_shape to pages_owner_shape;
alter table public.page_placements rename constraint splash_placements_pkey to page_placements_pkey;
alter table public.page_placements rename constraint splash_placements_splash_id_fkey to page_placements_page_id_fkey;
alter table public.page_placements rename constraint splash_placements_pool_id_fkey to page_placements_group_id_fkey;
alter table public.page_placements rename constraint splash_placements_pool_lane_fkey to page_placements_group_category_fkey;
alter table public.group_invites rename constraint pool_invites_token_shape to group_invites_token_shape;
alter table public.group_invites rename constraint pool_invites_pkey to group_invites_pkey;
alter table public.group_invites rename constraint pool_invites_token_key to group_invites_token_key;
alter table public.group_invites rename constraint pool_invites_pool_id_fkey to group_invites_group_id_fkey;
alter table public.groups rename constraint pools_owner_id_fkey to groups_owner_id_fkey;
alter table public.group_invites rename constraint pool_invites_created_by_fkey to group_invites_created_by_fkey;
alter table public.pages rename constraint splashes_own_pool_id_fkey to pages_own_group_id_fkey;
alter table public.pages rename constraint splashes_own_pool_shape to pages_own_group_shape;
alter table public.pages rename constraint splashes_own_pool_placed to pages_own_group_placed;
alter table public.page_origins rename constraint splash_origins_pkey to page_origins_pkey;
alter table public.page_origins rename constraint splash_origins_splash_id_fkey to page_origins_page_id_fkey;
alter table public.board_layouts rename constraint board_layouts_splash_id_fkey to board_layouts_page_id_fkey;
alter table public.board_layouts rename constraint board_layouts_pool_id_fkey to board_layouts_group_id_fkey;
alter table public.pages rename constraint splashes_dated to pages_dated;
alter table public.pages rename constraint splashes_personal_lane to pages_personal_category;
alter table public.pages rename constraint splashes_declared_lane_id_fkey to pages_declared_category_id_fkey;
alter table public.note_reactions rename constraint ripple_reactions_emoji to note_reactions_emoji;
alter table public.note_reactions rename constraint ripple_reactions_pkey to note_reactions_pkey;
alter table public.note_reactions rename constraint ripple_reactions_ripple_id_fkey to note_reactions_note_id_fkey;
alter table public.note_reactions rename constraint ripple_reactions_user_id_fkey to note_reactions_user_id_fkey;
alter table public.pages rename constraint splashes_notify_new_post to pages_notify_new_post;
alter table public.note_replies rename constraint ripple_replies_body to note_replies_body;
alter table public.note_replies rename constraint ripple_replies_pkey to note_replies_pkey;
alter table public.note_replies rename constraint ripple_replies_ripple_id_fkey to note_replies_note_id_fkey;
alter table public.note_replies rename constraint ripple_replies_author_id_fkey to note_replies_author_id_fkey;
alter table public.note_replies rename constraint ripple_replies_hidden_by_fkey to note_replies_hidden_by_fkey;
alter table public.category_mappings rename constraint lane_mappings_share_on_default to category_mappings_share_on_default;
alter table public.category_mappings rename constraint lane_mappings_keep_default to category_mappings_keep_default;
alter table public.pages rename constraint splashes_invite_all_joint to pages_invite_all_joint;
alter table public.joint_invitees rename constraint joint_invitees_splash_id_fkey to joint_invitees_page_id_fkey;
alter table public.joint_invitees rename constraint joint_invitees_pool_id_fkey to joint_invitees_group_id_fkey;
alter table public.notes rename constraint ripples_thread_placement_fkey to notes_thread_placement_fkey;
alter table public.page_placements rename constraint splash_placements_notify_new_post to page_placements_notify_new_post;
alter table public.note_replies rename constraint ripple_replies_thread_pool_id_fkey to note_replies_thread_group_id_fkey;
alter table public.note_reactions rename constraint ripple_reactions_thread_pool_id_fkey to note_reactions_thread_group_id_fkey;
alter table public.groups rename constraint pools_theme to groups_theme;
alter table public.pages rename constraint splashes_description_length to pages_description_length;
alter table public.group_notification_defaults rename constraint pool_notification_defaults_value to group_notification_defaults_value;
alter table public.group_notification_defaults rename constraint pool_notification_defaults_pkey to group_notification_defaults_pkey;
alter table public.group_notification_defaults rename constraint pool_notification_defaults_pool_id_fkey to group_notification_defaults_group_id_fkey;
alter table public.member_notification_prefs rename constraint member_notification_prefs_pool_id_fkey to member_notification_prefs_group_id_fkey;
alter table public.notifications rename constraint notifications_pool_id_fkey to notifications_group_id_fkey;
alter table public.notifications rename constraint notifications_splash_id_fkey to notifications_page_id_fkey;
alter table public.member_group_settings rename constraint member_pool_settings_theme to member_group_settings_theme;
alter table public.member_group_settings rename constraint member_pool_settings_pkey to member_group_settings_pkey;
alter table public.member_group_settings rename constraint member_pool_settings_pool_id_fkey to member_group_settings_group_id_fkey;
alter table public.member_group_settings rename constraint member_pool_settings_user_id_fkey to member_group_settings_user_id_fkey;
alter table public.home_filing rename constraint home_filing_splash_id_fkey to home_filing_page_id_fkey;
alter table public.home_filing rename constraint home_filing_my_lane_id_fkey to home_filing_my_category_id_fkey;
alter table public.notes rename constraint ripples_removed_is_empty to notes_removed_is_empty;
alter table public.groups rename constraint pools_theme_mode to groups_theme_mode;
alter table public.member_group_settings rename constraint member_pool_settings_theme_mode to member_group_settings_theme_mode;
alter table public.group_removed_members rename constraint pool_removed_members_pkey to group_removed_members_pkey;
alter table public.group_removed_members rename constraint pool_removed_members_pool_id_fkey to group_removed_members_group_id_fkey;
alter table public.group_removed_members rename constraint pool_removed_members_user_id_fkey to group_removed_members_user_id_fkey;
alter table public.group_removed_members rename constraint pool_removed_members_removed_by_fkey to group_removed_members_removed_by_fkey;
alter table public.notes rename constraint ripples_media_meta_object to notes_media_meta_object;
alter table public.note_replies rename constraint ripple_replies_quote to note_replies_quote;
alter table public.note_replies rename constraint ripple_replies_quote_at to note_replies_quote_at;
alter table public.page_seen rename constraint splash_seen_pkey to page_seen_pkey;
alter table public.page_seen rename constraint splash_seen_user_id_fkey to page_seen_user_id_fkey;
alter table public.page_seen rename constraint splash_seen_splash_id_fkey to page_seen_page_id_fkey;
alter table public.group_seen rename constraint pool_seen_pkey to group_seen_pkey;
alter table public.group_seen rename constraint pool_seen_user_id_fkey to group_seen_user_id_fkey;
alter table public.group_seen rename constraint pool_seen_pool_id_fkey to group_seen_group_id_fkey;
alter index public.pool_lanes_pool_idx rename to group_categories_group_idx;
alter index public.ripples_author_day_idx rename to notes_author_day_idx;
alter index public.ripples_created_idx rename to notes_created_idx;
alter index public.ripple_audience_ripple_idx rename to note_audience_note_idx;
alter index public.ripple_audience_lock_idx rename to note_audience_lock_idx;
alter index public.ripples_parent_idx rename to notes_parent_idx;
alter index public.splashes_owner_idx rename to pages_owner_idx;
alter index public.ripples_splash_idx rename to notes_page_idx;
alter index public.splashes_session_idx rename to pages_session_idx;
alter index public.splashes_pinned_idx rename to pages_pinned_idx;
alter index public.pool_members_user_idx rename to group_members_user_idx;
alter index public.lane_mappings_pool_idx rename to category_mappings_group_idx;
alter index public.splashes_pool_idx rename to pages_group_idx;
alter index public.splash_placements_pool_idx rename to page_placements_group_idx;
alter index public.pool_invites_pool_idx rename to group_invites_group_idx;
alter index public.splashes_own_pool_idx rename to pages_own_group_idx;
alter index public.splash_origins_splash_idx rename to page_origins_page_idx;
alter index public.board_layouts_pool rename to board_layouts_group;
alter index public.ripple_reactions_user_idx rename to note_reactions_user_idx;
alter index public.ripple_replies_ripple_idx rename to note_replies_note_idx;
alter index public.ripple_replies_author_idx rename to note_replies_author_idx;
alter index public.lane_mappings_one_default rename to category_mappings_one_default;
alter index public.lane_mappings_one_home rename to category_mappings_one_home;
alter index public.joint_invitees_pool_key rename to joint_invitees_group_key;
alter index public.ripples_thread_idx rename to notes_thread_idx;
alter index public.board_layouts_pool_once rename to board_layouts_group_once;
alter index public.ripple_replies_thread_idx rename to note_replies_thread_idx;
alter index public.ripple_reactions_thread_idx rename to note_reactions_thread_idx;
alter index public.home_filing_lane rename to home_filing_category;
alter index public.splash_seen_splash_idx rename to page_seen_page_idx;
alter index public.pool_seen_pool_idx rename to group_seen_group_idx;
alter trigger ripples_touch_last_active on public.notes rename to notes_touch_last_active;
alter trigger ripples_set_started_at on public.notes rename to notes_set_started_at;
alter trigger ripples_check_inner on public.notes rename to notes_check_inner;
alter trigger ripples_parent_contains_children on public.notes rename to notes_parent_contains_children;
alter trigger splashes_hold_joint on public.pages rename to pages_hold_joint;
alter trigger ripples_set_written_on on public.notes rename to notes_set_written_on;
alter trigger splashes_set_written_on on public.pages rename to pages_set_written_on;
alter trigger splashes_hold_own_pool on public.pages rename to pages_hold_own_group;
alter trigger splashes_own_pool_placed on public.pages rename to pages_own_group_placed;
alter trigger splash_placements_hold_own_pool on public.page_placements rename to page_placements_hold_own_group;
alter trigger splash_placements_snapshot_origin on public.page_placements rename to page_placements_snapshot_origin;
alter trigger pools_refresh_origin on public.groups rename to groups_refresh_origin;
alter trigger pool_lanes_refresh_origin on public.group_categories rename to group_categories_refresh_origin;
alter trigger ripples_hold_inheritance on public.notes rename to notes_hold_inheritance;
alter trigger splashes_settle_range on public.pages rename to pages_settle_range;
alter trigger splashes_hold_dated_ripples on public.pages rename to pages_hold_dated_notes;
alter trigger lane_mappings_keep_default on public.category_mappings rename to category_mappings_keep_default;
alter trigger splashes_settle_joint_invite_all on public.pages rename to pages_settle_joint_invite_all;
alter trigger splashes_hold_joint_invite_all on public.pages rename to pages_hold_joint_invite_all;
alter trigger ripples_hold_thread on public.notes rename to notes_hold_thread;
alter trigger splashes_detach_threads on public.pages rename to pages_detach_threads;
alter trigger splashes_notify_new_post on public.pages rename to pages_notify_new_post;
alter trigger splash_placements_notify_new_post on public.page_placements rename to page_placements_notify_new_post;
alter trigger splash_placements_unnotify on public.page_placements rename to page_placements_unnotify;
alter trigger ripple_replies_notify on public.note_replies rename to note_replies_notify;
alter trigger ripple_replies_unnotify_hidden on public.note_replies rename to note_replies_unnotify_hidden;
alter trigger ripple_reactions_notify on public.note_reactions rename to note_reactions_notify;
alter trigger pool_members_unnotify_left on public.group_members rename to group_members_unnotify_left;
alter trigger ripple_replies_thread on public.note_replies rename to note_replies_thread;
alter trigger ripple_reactions_thread on public.note_reactions rename to note_reactions_thread;
alter trigger pools_close_threads on public.groups rename to groups_close_threads;

-- function bodies over the new names
CREATE OR REPLACE FUNCTION public.note_author(rid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select author_id from public.notes where id = rid;
$function$;

CREATE OR REPLACE FUNCTION public.record_note_view(rid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.can_see_note(rid) then
    raise exception 'ripple not visible' using errcode = '42501';
  end if;

  -- Authors do not witness themselves, so opening one's own Ripple is a
  -- no-op rather than an error: it happens constantly (A6).
  if public.note_author(rid) = auth.uid() then
    return;
  end if;

  -- Re-opening refreshes viewed_at; the count is people, not openings.
  insert into public.note_views (note_id, viewer_id, viewed_at)
  values (rid, auth.uid(), now())
  on conflict (note_id, viewer_id) do update set viewed_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.can_see_note(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.notes r
     where r.id = rid
       and (
         r.author_id = auth.uid()
         or public.note_in_my_groups(r.id)
       )
  );
$function$;

CREATE OR REPLACE FUNCTION public.set_note_started_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  zone text;
begin
  if new.occurred_time is null then
    new.started_at := null;
    return new;
  end if;

  select timezone into zone from public.profiles where id = new.author_id;
  -- timezone(text, timestamp) is immutable, which is what lets the span below
  -- be indexed at all.
  new.started_at := timezone(coalesce(zone, 'UTC'), (new.occurred_on + new.occurred_time));
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.note_span(started timestamp with time zone, ended timestamp with time zone)
 RETURNS tstzrange
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when started is null then null
    -- A running timer holds the axis until it is stopped, which is what makes
    -- "at most one in-progress timer" fall out of the same constraint.
    when ended is null then tstzrange(started, 'infinity', '[)')
    -- Half-open, so back-to-back records touching at an endpoint do not
    -- overlap: 09:00-10:00 and 10:00-11:00 are adjacent, not concurrent.
    when ended > started then tstzrange(started, ended, '[)')
    -- A drop is a point, and a point inside a span *is* inside it. An empty
    -- range would overlap nothing and let drops land on top of a session.
    else tstzrange(started, started, '[]')
  end
$function$;

CREATE OR REPLACE FUNCTION public.check_inner_note()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  parent public.notes%rowtype;
begin
  if new.parent_note_id is null then
    return new;
  end if;

  select * into parent from public.notes where id = new.parent_note_id;

  if parent.id is null then
    raise exception 'parent ripple % does not exist', new.parent_note_id;
  end if;
  if parent.author_id <> new.author_id then
    raise exception 'an inner ripple must share its parent''s author';
  end if;
  -- One level only: an inner ripple is a thing that happened during a
  -- session, not the root of another tree.
  if parent.parent_note_id is not null then
    raise exception 'an inner ripple cannot carry inner ripples';
  end if;
  if parent.started_at is null then
    raise exception 'a date-only Ripple has no span to sit inside';
  end if;
  if new.started_at is null
     or not (public.note_span(parent.started_at, parent.ended_at)
             @> public.note_span(new.started_at, new.ended_at)) then
    raise exception 'an inner ripple must lie within its parent''s span';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.note_is_locked(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.note_audience a
     where a.target_type = 'lock'
       and a.note_id in (
         select rid
         union all
         select parent_note_id from public.notes where id = rid
       )
  );
$function$;

CREATE OR REPLACE FUNCTION public.check_parent_contains_children()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  stray public.notes%rowtype;
begin
  -- Only a parent can strand children; a child's own move is 0002's job.
  if new.parent_note_id is not null then
    return new;
  end if;

  select c.* into stray
    from public.notes c
   where c.parent_note_id = new.id
     and not (
       public.note_span(new.started_at, new.ended_at)
       @> public.note_span(c.started_at, c.ended_at)
     )
   limit 1;

  if stray.id is not null then
    raise exception 'inner ripple % falls outside the session span', stray.id
      using errcode = '23514';
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.is_current_member(pid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null and exists (
    select 1
      from public.group_members m
     where m.group_id = pid
       and m.user_id = auth.uid()
       and m.left_at is null
  );
$function$;

CREATE OR REPLACE FUNCTION public.member_visible(pid uuid, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.group_members m
     where m.group_id = pid
       and m.user_id = uid
       and (m.left_at is null or m.keep_on_leave)
  );
$function$;

CREATE OR REPLACE FUNCTION public.shares_group(other uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.group_members mine
      join public.group_members theirs on theirs.group_id = mine.group_id
     where mine.user_id = auth.uid()
       and mine.left_at is null
       and theirs.user_id = other
  );
$function$;

CREATE OR REPLACE FUNCTION public.page_owner(sid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select owner_id from public.pages where id = sid;
$function$;

CREATE OR REPLACE FUNCTION public.page_in_my_groups(sid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.pages s
     where s.id = sid
       and (
         (s.owner_id is null and public.is_current_member(s.group_id))
         or exists (
           select 1
             from public.page_placements p
            where p.page_id = s.id
              and p.shared
              and public.is_current_member(p.group_id)
              and public.member_visible(p.group_id, s.owner_id)
         )
       )
  );
$function$;

CREATE OR REPLACE FUNCTION public.page_writable(sid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.pages s
     where s.id = sid
       and (
         s.owner_id = auth.uid()
         or (s.owner_id is null and public.is_current_member(s.group_id))
       )
  );
$function$;

CREATE OR REPLACE FUNCTION public.hold_joint_page()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.owner_id is null
     and coalesce(current_setting('weming.reshape', true), '') <> 'on'
     and (
       new.owner_id is not null
       or new.group_id is distinct from old.group_id
       -- Its opener's account gone (the foreign key sets null): the one change allowed.
       or (new.created_by is distinct from old.created_by and new.created_by is not null)
     ) then
    raise exception 'a joint splash stays in its pool' using errcode = '42501';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.note_in_my_groups(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.notes r
      join public.pages s on s.id = r.page_id
     where r.id = rid
       and not public.note_is_locked(r.id)
       and (
         (s.owner_id is null
           and public.is_current_member(s.group_id)
           -- A placeholder (0061) has no author: the pool reads it.
           and (r.author_id is null or public.member_visible(s.group_id, r.author_id)))
         or (s.owner_id = r.author_id and public.page_in_my_groups(s.id))
         -- A member's ripple on someone's record (0035): followed by
         -- keep_on_leave; read by the record's owner, on or off, and by
         -- the pool's current members while the record is shared there.
         -- A placeholder there (0065) has no author: the thread reads it.
         or (r.thread_group_id is not null
           and s.owner_id is not null
           and (r.author_id is null or public.member_visible(r.thread_group_id, r.author_id))
           and (
             s.owner_id = auth.uid()
             or (public.is_current_member(r.thread_group_id)
               and public.member_visible(r.thread_group_id, s.owner_id)
               and exists (
                 select 1 from public.page_placements p
                  where p.page_id = s.id and p.group_id = r.thread_group_id and p.shared
               ))
           ))
         -- A thread handed over when I left its pool with remove (0061):
         -- mine to read on my record as it stood then, nothing written after.
         or (s.owner_id is null
           and r.author_id is not null
           and exists (
             select 1 from public.page_placements p
               join public.pages o on o.id = p.page_id
              where p.handed_to = s.id
                and o.owner_id = auth.uid()
                and r.created_at <= p.handed_at
           ))
       )
  );
$function$;

CREATE OR REPLACE FUNCTION public.category_is_mine_in(plid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.group_categories l
     where l.id = plid
       and public.is_current_member(l.group_id)
  );
$function$;

CREATE OR REPLACE FUNCTION public._require_member(pid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.group_members
     where group_id = pid and user_id = uid and left_at is null
  ) then
    raise exception 'not a member of this pool' using errcode = '42501';
  end if;
  return uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public._invite_group(p_token text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.group_id
    from public.group_invites i
   where i.token = p_token
     and i.revoked_at is null
     and i.expires_at > now();
$function$;

CREATE OR REPLACE FUNCTION public._page_category(sid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select declared_category_id from public.pages where id = sid;
$function$;

CREATE OR REPLACE FUNCTION public.revoke_invite(p_invite uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid;
begin
  perform public._require_uid();
  select group_id into pid from public.group_invites where id = p_invite;
  if pid is null then
    raise exception 'no such invite' using errcode = 'P0002';
  end if;
  perform public._require_member(pid);
  update public.group_invites set revoked_at = now()
   where id = p_invite and revoked_at is null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_own_group()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.own_group_id is distinct from old.own_group_id
     and coalesce(current_setting('weming.pool_teardown', true), '') <> 'on'
     and coalesce(current_setting('weming.reshape', true), '') <> 'on' then
    raise exception 'a Just-mine splash stays in its pool' using errcode = '42501';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_written_on()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  author uuid;
  zone text;
begin
  if tg_op = 'UPDATE' then
    new.written_on := old.written_on;
    return new;
  end if;

  if new.written_on is not null
     and current_setting('weming.inherit_backfill', true) = 'on' then
    return new;
  end if;

  if tg_table_name = 'notes' then
    author := new.author_id;
  else
    author := coalesce(new.owner_id, new.created_by);
  end if;
  select timezone into zone from public.profiles where id = author;
  new.written_on := (timezone(coalesce(zone, 'UTC'), coalesce(new.created_at, now())))::date;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.check_own_group_placed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.own_group_id is not null and not exists (
    select 1 from public.page_placements p
     where p.page_id = new.id and p.group_id = new.own_group_id
       and (p.shared or p.handed_to is not null)
  ) then
    raise exception 'a Just-mine splash must be placed in its pool' using errcode = '23514';
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.snapshot_placement_origin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  select p.name, l.name, l.icon
    into new.origin_group_name, new.origin_group_category_name, new.origin_group_category_icon
    from public.groups p
    join public.group_categories l on l.group_id = p.id
   where p.id = new.group_id and l.id = new.group_category_id;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_group_origin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.page_placements sp
     set origin_group_name = new.name
    from public.pages s
   where sp.group_id = new.id
     and s.id = sp.page_id
     and exists (
       select 1 from public.group_members m
        where m.group_id = new.id and m.user_id = s.owner_id and m.left_at is null
     );
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.refresh_group_category_origin()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.page_placements sp
     set origin_group_category_name = new.name,
         origin_group_category_icon = new.icon
    from public.pages s
   where sp.group_category_id = new.id
     and s.id = sp.page_id
     and exists (
       select 1 from public.group_members m
        where m.group_id = new.group_id and m.user_id = s.owner_id and m.left_at is null
     );
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_own_group_placement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  own uuid;
  page_id uuid := coalesce(new.page_id, old.page_id);
begin
  select own_group_id into own from public.pages where id = page_id;
  -- Not a pool record, or the splash itself is being deleted (the cascade
  -- runs after its row is gone), or the pool is torn down, or a conversion
  -- is reshaping it: no rule here.
  if own is null
     or coalesce(current_setting('weming.pool_teardown', true), '') = 'on'
     or coalesce(current_setting('weming.reshape', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  -- Its placements in other pools come and go as a Home record's do (0056);
  -- the origin's stays, shared, in its pool.
  if tg_op = 'UPDATE' and old.group_id = own and (new.group_id <> old.group_id or not new.shared) then
    raise exception 'a pool record is always shared to its pool' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and old.group_id <> own and new.group_id = own then
    raise exception 'a pool record has one placement in its pool' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' and old.group_id = own then
    raise exception 'a pool record is always shared to its pool' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$function$;

CREATE OR REPLACE FUNCTION public.visible_avatars(uids uuid[])
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(u), '{}')
    from unnest(uids) as u
   where auth.uid() is not null
     and (
       u = auth.uid()
       or exists (
         select 1
           from public.group_members mine
           join public.group_members theirs on theirs.group_id = mine.group_id
          where mine.user_id = auth.uid()
            and mine.left_at is null
            and theirs.user_id = u
            and theirs.left_at is null
       )
     );
$function$;

CREATE OR REPLACE FUNCTION public._require_only_mine(sid uuid, uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from public.notes where page_id = sid and author_id <> uid) then
    raise exception 'others have written here' using errcode = '42501';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public._place_on(sid uuid, uid uuid, cid uuid, plid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid;
begin
  -- `cid` is no longer read: a record is placed per record (0033).
  select group_id into pid from public.group_categories where id = plid;
  if pid is null then
    raise exception 'no such pool lane' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  insert into public.page_placements (page_id, group_id, group_category_id, shared)
  values (sid, pid, plid, true)
  on conflict (page_id, group_id)
  do update set group_category_id = excluded.group_category_id, shared = true, updated_at = now();
end;
$function$;

CREATE OR REPLACE FUNCTION public.stamp_board_layout()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'UPDATE' and (
    new.page_id <> old.page_id
    or new.scope <> old.scope
    or new.group_id is distinct from old.group_id
    or new.user_id is distinct from old.user_id
  ) then
    raise exception 'a layout stays with its splash and its owner' using errcode = '42501';
  end if;
  -- Its editor's account gone (on delete set null): nobody edited it.
  if tg_op = 'UPDATE' and new.updated_by is null and old.updated_by is not null
     and new.layout is not distinct from old.layout then
    return new;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.is_group_creator(object_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.groups p
      join public.group_members m on m.group_id = p.id
     where p.id::text = object_name
       and p.owner_id = auth.uid()
       and m.user_id = auth.uid()
       and m.left_at is null
  );
$function$;

CREATE OR REPLACE FUNCTION public.visible_group_photos(pids uuid[])
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(pid), '{}')
    from unnest(pids) as pid
   where auth.uid() is not null
     and exists (
       select 1 from public.group_members m
        where m.group_id = pid and m.user_id = auth.uid() and m.left_at is null
     );
$function$;

CREATE OR REPLACE FUNCTION public.invite_photo(p_token text)
 RETURNS TABLE(photo_path text, photo_version integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.photo_path, p.photo_version
    from public.groups p
   where p.id = public._invite_group(p_token)
     and p.photo_path is not null;
$function$;

CREATE OR REPLACE FUNCTION public.page_in_group(sid uuid, pid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.pages s
     where s.id = sid and s.owner_id is null and s.group_id = pid
  ) or exists (
    select 1 from public.page_placements p
     where p.page_id = sid and p.group_id = pid and p.shared
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_respond(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null
     and public.can_see_note(rid)
     and not public.note_is_locked(rid);
$function$;

CREATE OR REPLACE FUNCTION public.settle_page_range()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.declared_start is null then
    new.declared_start := new.written_on;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public._set_links(pid uuid, uid uuid, p_links jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  link jsonb;
  plid uuid;
  cid uuid;
  mid uuid;
  wants_default boolean;
begin
  if p_links is not null and jsonb_typeof(p_links) <> 'array' then
    raise exception 'links must be an array' using errcode = '22023';
  end if;

  -- Gone: every link not in the set ("Don't connect" is a null lane).
  delete from public.category_mappings m
   where m.group_id = pid and m.user_id = uid
     and not exists (
       select 1 from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) e
        where (e ->> 'group_category_id')::uuid = m.group_category_id
          and nullif(e ->> 'my_category_id', '')::uuid = m.my_category_id
     );

  -- Markers cleared, then set row by row: the partial unique indexes check
  -- each row as it is written.
  update public.category_mappings
     set is_default = false, share_by_default = null, is_home = false
   where group_id = pid and user_id = uid
     and (is_default or is_home);

  for link in select * from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) loop
    plid := (link ->> 'group_category_id')::uuid;
    cid := nullif(link ->> 'my_category_id', '')::uuid;
    if cid is null then
      continue;
    end if;
    if not exists (select 1 from public.group_categories where id = plid and group_id = pid) then
      raise exception 'pool lane % is not in this pool', plid using errcode = '42501';
    end if;
    if not exists (select 1 from public.my_categories where id = cid and user_id = uid) then
      raise exception 'lane % is not yours', cid using errcode = '42501';
    end if;

    insert into public.category_mappings (user_id, my_category_id, group_category_id, group_id)
    values (uid, cid, plid, pid)
    on conflict (my_category_id, group_category_id) do update set group_id = excluded.group_id
    returning id into mid;

    wants_default := coalesce((link ->> 'is_default')::boolean, false);
    update public.category_mappings
       set is_home = coalesce((link ->> 'is_home')::boolean, false),
           is_default = wants_default,
           share_by_default = case when wants_default
                                   then coalesce((link ->> 'share_by_default')::boolean, false)
                              end
     where id = mid;
  end loop;
  -- A (my lane, pool) left with no default gets its oldest link, at commit.
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_note_inheritance()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s record;
  checked boolean;
begin
  if new.page_id is null then
    raise exception 'a ripple belongs to a splash' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    if new.occurred_time is not null
       or new.ended_at is not null
       or new.parent_note_id is not null then
      raise exception 'a ripple takes its lane and date from its splash' using errcode = '23514';
    end if;
    checked := new.occurred_on is not null;
  else
    if new.occurred_time is distinct from old.occurred_time
       or new.ended_at is distinct from old.ended_at
       or new.started_at is distinct from old.started_at
       or new.parent_note_id is distinct from old.parent_note_id then
      raise exception 'a ripple''s own lane and date are kept as written' using errcode = '23514';
    end if;
    -- A day is checked when it is set or changed here, or carried to
    -- another splash; one left as it was stays as written.
    checked := new.occurred_on is not null
               and (new.occurred_on is distinct from old.occurred_on
                    or new.page_id is distinct from old.page_id);
    -- Cleared: allowed only where a day could be set, a range splash.
    if new.occurred_on is null and old.occurred_on is not null then
      select declared_end into s from public.pages where id = new.page_id;
      if s.declared_end is null then
        raise exception 'a ripple''s own lane and date are kept as written' using errcode = '23514';
      end if;
    end if;
  end if;

  if checked then
    select coalesce(declared_start, written_on) as start, declared_end
      into s
      from public.pages where id = new.page_id;
    if s.declared_end is null then
      raise exception 'a ripple takes its splash''s date: this splash has no range'
        using errcode = '23514';
    end if;
    if new.occurred_on < s.start or new.occurred_on > s.declared_end then
      raise exception 'That day is outside this splash''s range.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.responder_visible(rid uuid, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select uid = auth.uid()
      or uid = public.note_author(rid)
      or exists (
        select 1 from public._note_groups(rid) p(group_id)
         where public.member_visible(p.group_id, uid)
      );
$function$;

CREATE OR REPLACE FUNCTION public._note_groups(rid uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.group_id
    from public.notes r
    join public.pages s on s.id = r.page_id
   where r.id = rid and s.owner_id is null and s.group_id is not null
  union
  select p.group_id
    from public.notes r
    join public.page_placements p on p.page_id = r.page_id and p.shared
   where r.id = rid
     and (r.thread_group_id is null or p.group_id = r.thread_group_id);
$function$;

CREATE OR REPLACE FUNCTION public.can_read_responses(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null
     and public.can_see_note(rid)
     and (not public.note_is_locked(rid) or public.note_author(rid) = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.responder_former(rid uuid, uid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public._note_groups(rid))
     and not exists (
       select 1
         from public._note_groups(rid) p(group_id)
         join public.group_members m on m.group_id = p.group_id and m.user_id = uid
        where m.left_at is null
     );
$function$;

CREATE OR REPLACE FUNCTION public.edit_reply(p_reply uuid, p_body text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rep public.note_replies%rowtype;
begin
  select * into rep from public.note_replies where id = p_reply for update;
  if rep.id is null or rep.author_id <> uid then
    raise exception 'That reply is not yours.' using errcode = '42501';
  end if;
  if rep.hidden_at is not null then
    raise exception 'That reply was hidden by the ripple''s author.' using errcode = '42501';
  end if;
  if not public.can_respond(rep.note_id) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  update public.note_replies
     set body = btrim(coalesce(p_body, '')), edited_at = now()
   where id = p_reply;
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_reply(p_reply uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  delete from public.note_replies where id = p_reply and author_id = uid;
  if not found then
    raise exception 'That reply is not yours.' using errcode = '42501';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hide_reply(p_reply uuid, p_hidden boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  select note_id into rid from public.note_replies where id = p_reply for update;
  if rid is null or public.note_author(rid) is distinct from uid then
    raise exception 'Only the ripple''s author can hide a reply.' using errcode = '42501';
  end if;
  update public.note_replies
     set hidden_at = case when p_hidden then now() end,
         hidden_by = case when p_hidden then uid end
   where id = p_reply;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_dated_notes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  next_start date := coalesce(new.declared_start, new.written_on);
begin
  -- Only dates that count: inside the range as it was. A splash with no end
  -- date had no dated ripple that placed anything.
  if old.declared_end is null then
    return new;
  end if;
  if exists (
    select 1 from public.notes r
     where r.page_id = new.id
       and r.occurred_on between coalesce(old.declared_start, old.written_on) and old.declared_end
       and (new.declared_end is null
            or r.occurred_on < next_start
            or r.occurred_on > new.declared_end)
  ) then
    raise exception 'Some entries are dated outside this range.' using errcode = '23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public._settle_category_default(cid uuid, pid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (
    select 1 from public.category_mappings
     where my_category_id = cid and group_id = pid and is_default
  ) then
    update public.category_mappings
       set is_default = true, share_by_default = false
     where id = (
       select id from public.category_mappings
        where my_category_id = cid and group_id = pid
        order by created_at, id
        limit 1
     );
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.keep_category_default()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public._settle_category_default(old.my_category_id, old.group_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public._settle_category_default(new.my_category_id, new.group_id);
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public._home_category_for(sid uuid, uid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.my_category_id
    from public.pages s
    join public.category_mappings m
      on m.group_category_id = coalesce(
           s.group_category_id,
           (select p.group_category_id from public.page_placements p
             where p.page_id = s.id and p.group_id = s.own_group_id)
         )
   where s.id = sid
     and m.user_id = uid
     and m.is_home;
$function$;

CREATE OR REPLACE FUNCTION public._joint_group(sid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select group_id from public.pages where id = sid and owner_id is null;
$function$;

CREATE OR REPLACE FUNCTION public._require_owner(pid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(pid);
begin
  perform 1 from public.groups where id = pid and owner_id = uid for update;
  if not found then
    raise exception 'Only the Pool''s owner can do that.' using errcode = '42501';
  end if;
  return uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hold_note_thread()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  owner uuid;
begin
  if tg_op = 'UPDATE'
     and new.thread_group_id is distinct from old.thread_group_id
     and new.page_id is not distinct from old.page_id then
    raise exception 'a ripple stays in the pool it was written in' using errcode = '23514';
  end if;
  if new.page_id is null then
    return new;
  end if;
  select owner_id into owner from public.pages where id = new.page_id;
  if new.thread_group_id is null then
    if owner is not null and owner <> new.author_id then
      raise exception 'a ripple on someone else''s record is written in one of its pools'
        using errcode = '23514';
    end if;
  elsif owner is null or owner = new.author_id then
    raise exception 'only someone else''s ripple on a record carries its pool'
      using errcode = '23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.note_writable(sid uuid, tp uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when tp is null then public.page_writable(sid)
    else exists (
      select 1
        from public.pages s
        join public.page_placements p on p.page_id = s.id and p.group_id = tp
       where s.id = sid
         and s.owner_id is not null
         and s.owner_id <> auth.uid()
         and p.shared
         and public.is_current_member(tp)
         and (
           p.invite_all
           or exists (
             select 1 from public.joint_invitees i
              where i.page_id = sid and i.group_id = tp and i.user_id = auth.uid()
           )
         )
    )
  end;
$function$;

CREATE OR REPLACE FUNCTION public._detach_thread(sid uuid, pid uuid, made jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  rec record;
  pl record;
  group_name text;
  writer uuid;
  cid uuid;
  nid uuid;
begin
  select title, icon, declared_start, declared_end into rec from public.pages where id = sid;
  select sp.group_category_id, l.name, l.icon into pl
    from public.page_placements sp
    join public.group_categories l on l.id = sp.group_category_id
   where sp.page_id = sid and sp.group_id = pid;
  select name into group_name from public.groups where id = pid;
  for writer in
    select distinct author_id from public.notes where page_id = sid and thread_group_id = pid
  loop
    cid := coalesce(
      (made ->> (writer || ':' || pl.group_category_id))::uuid,
      (select f.my_category_id from public.home_filing f
        where f.user_id = writer and f.page_id = sid),
      (select m.my_category_id from public.category_mappings m
        where m.user_id = writer and m.group_category_id = pl.group_category_id and m.is_home),
      (select c.id from public.my_categories c
        where c.user_id = writer and lower(c.name) = lower(pl.name)
        order by c.position limit 1)
    );
    if cid is null then
      insert into public.my_categories (user_id, name, icon, position)
      values (
        writer,
        pl.name,
        pl.icon,
        coalesce((select max(position) + 1 from public.my_categories where user_id = writer), 0)
      )
      returning id into cid;
    end if;
    insert into public.pages
      (owner_id, title, icon, declared_start, declared_end, declared_category_id, created_at)
    values (
      writer,
      rec.title,
      rec.icon,
      rec.declared_start,
      rec.declared_end,
      cid,
      (select min(created_at) from public.notes
        where page_id = sid and thread_group_id = pid and author_id = writer)
    )
    returning id into nid;
    update public.notes
       set page_id = nid, thread_group_id = null
     where page_id = sid and thread_group_id = pid and author_id = writer;
    insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
    values (nid, coalesce(group_name, 'A pool'), pl.name, pl.icon);
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.detach_threads_on_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  tp uuid;
begin
  if old.owner_id is not null then
    for tp in
      select distinct thread_group_id from public.notes
       where page_id = old.id and thread_group_id is not null
    loop
      if coalesce(current_setting('weming.pool_teardown', true), '') = 'on'
         or public._hand_over_thread(old.id, tp) is null then
        perform public._detach_thread(old.id, tp);
      end if;
    end loop;
  end if;
  return old;
end;
$function$;

CREATE OR REPLACE FUNCTION public._settle_group_owner(pid uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  heir uuid;
begin
  if exists (
    select 1 from public.groups pl
      join public.group_members m on m.group_id = pl.id and m.user_id = pl.owner_id
     where pl.id = pid and m.left_at is null
  ) then
    return 'kept';
  end if;
  select m.user_id into heir
    from public.group_members m
   where m.group_id = pid and m.left_at is null
   order by m.joined_at, m.user_id
   limit 1;
  if heir is not null then
    update public.groups set owner_id = heir where id = pid;
    return 'given';
  end if;
  perform public._teardown_group(pid);
  return 'torn';
end;
$function$;

CREATE OR REPLACE FUNCTION public._group_heir(pid uuid, leaving uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.user_id
    from public.group_members m
   where m.group_id = pid and m.left_at is null and m.user_id <> leaving
   order by m.joined_at, m.user_id
   limit 1;
$function$;

CREATE OR REPLACE FUNCTION public._notification_value(uid uuid, pid uuid, p_type text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when coalesce((select s.paused from public.notification_settings s where s.user_id = uid), false)
      then 'off'
    else coalesce(
      (select m.value from public.member_notification_prefs m
        where m.group_id = pid and m.user_id = uid and m.type = p_type),
      (select d.value from public.group_notification_defaults d
        where d.group_id = pid and d.type = p_type),
      case p_type when 'new_post' then 'invited' when 'reply' then 'on' else 'off' end
    )
  end;
$function$;

CREATE OR REPLACE FUNCTION public.group_creator_is_me(pid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null
     and exists (select 1 from public.groups p where p.id = pid and p.owner_id = auth.uid());
$function$;

CREATE OR REPLACE FUNCTION public.unnotify_placement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.notifications n
   where n.type = 'new_post' and n.read_at is null
     and n.page_id = old.page_id and n.group_id = old.group_id;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION private.response_notes()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select v.id
    from (select private.my_notes() as id union select private.group_notes()) v
   where auth.uid() is not null
     and (v.id not in (select private.locked_notes()) or v.id in (select private.my_notes()));
$function$;

CREATE OR REPLACE FUNCTION private.notes_on_my_records()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id from public.notes r
    join public.pages s on s.id = r.page_id
   where s.owner_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION private.my_groups_joint_pages()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id from public.pages s
   where s.owner_id is null and s.group_id in (select private.my_groups());
$function$;

CREATE OR REPLACE FUNCTION private.companions()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select theirs.user_id from public.group_members theirs
   where theirs.group_id in (select private.my_groups());
$function$;

CREATE OR REPLACE FUNCTION private.my_groups()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.group_id from public.group_members m
   where m.user_id = auth.uid() and m.left_at is null;
$function$;

CREATE OR REPLACE FUNCTION public._notification_group(rid uuid, actor uuid, recipient uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.notes%rowtype;
  s public.pages%rowtype;
  pid uuid;
begin
  select * into r from public.notes where id = rid;
  if r.id is null or r.page_id is null then
    return null;
  end if;
  select * into s from public.pages where id = r.page_id;
  if r.thread_group_id is not null then
    pid := r.thread_group_id;
    if not exists (
      select 1 from public.page_placements p
       where p.page_id = s.id and p.group_id = pid and p.shared
    ) then
      return null;
    end if;
  elsif s.owner_id is null then
    pid := s.group_id;
  else
    select p.group_id into pid
      from public.page_placements p
      join public.group_members mr
        on mr.group_id = p.group_id and mr.user_id = recipient and mr.left_at is null
     where p.page_id = s.id
       and p.shared
       and exists (
         select 1 from public.group_members ma
          where ma.group_id = p.group_id and ma.user_id = actor and ma.left_at is null
       )
     order by mr.joined_at, p.group_id
     limit 1;
    return pid;
  end if;
  if pid is null or not exists (
    select 1 from public.group_members m
     where m.group_id = pid and m.user_id = recipient and m.left_at is null
  ) then
    return null;
  end if;
  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_new_post()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  begin
    if tg_table_name = 'pages' then
      if new.owner_id is null then
        perform public._notify_new_post(new.id, new.group_id);
      end if;
    elsif tg_table_name = 'page_placements' then
      if new.shared then
        perform public._notify_new_post(new.page_id, new.group_id);
      end if;
    elsif tg_table_name = 'joint_invitees' then
      perform public._notify_new_post(
        new.page_id,
        coalesce(new.group_id, (select s.group_id from public.pages s where s.id = new.page_id))
      );
    end if;
  exception when others then
    raise warning 'notify_new_post: %', sqlerrm;
  end;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.notes%rowtype;
  s public.pages%rowtype;
  who uuid;
  pid uuid;
begin
  -- Mine to me alone (H77): a reply from no pool tells no one.
  if new.thread_group_id is null then
    return null;
  end if;
  begin
    select * into r from public.notes where id = new.note_id;
    select * into s from public.pages where id = r.page_id;
    for who in
      select distinct t.uid from (
        select r.author_id as uid
        union select s.owner_id
        union select x.author_id from public.notes x
               where s.owner_id is null and x.page_id = s.id
        union select y.author_id from public.note_replies y
               where y.note_id = new.note_id and y.id <> new.id
      ) t
       where t.uid is not null and t.uid <> new.author_id
    loop
      -- Only the thread's own people: its current members.
      pid := case when exists (
               select 1 from public.group_members m
                where m.group_id = new.thread_group_id and m.user_id = who and m.left_at is null
             ) then new.thread_group_id end;
      continue when pid is null;
      continue when public._notification_value(who, pid, 'reply') <> 'on';
      insert into public.notifications
        (recipient_id, type, group_id, page_id, note_id, reply_id, actor_id)
      values (who, 'reply', pid, s.id, new.note_id, new.id, new.author_id);
    end loop;
  exception when others then
    raise warning 'notify_reply: %', sqlerrm;
  end;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.unnotify_left_member()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.notifications n
   where n.recipient_id = new.user_id and n.group_id = new.group_id;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notify_reaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.notes%rowtype;
  pid uuid;
  held uuid;
begin
  begin
    select * into r from public.notes where id = new.note_id;
    if r.id is null or r.page_id is null or r.author_id = new.user_id then
      return null;
    end if;
    if new.thread_group_id is not null then
      pid := case when exists (
               select 1 from public.group_members m
                where m.group_id = new.thread_group_id and m.user_id = r.author_id and m.left_at is null
             ) then new.thread_group_id end;
    else
      pid := public._notification_group(new.note_id, new.user_id, r.author_id);
    end if;
    if pid is null or public._notification_value(r.author_id, pid, 'reaction') <> 'on' then
      return null;
    end if;
    select n.id into held
      from public.notifications n
     where n.recipient_id = r.author_id and n.group_id = pid and n.type = 'reaction'
       and n.created_at > now() - interval '1 hour'
     order by n.created_at desc
     limit 1
     for update;
    if held is not null then
      update public.notifications
         set count = count + 1,
             actor_id = new.user_id,
             page_id = r.page_id,
             note_id = new.note_id,
             read_at = null
       where id = held;
    else
      insert into public.notifications
        (recipient_id, type, group_id, page_id, note_id, actor_id)
      values (r.author_id, 'reaction', pid, r.page_id, new.note_id, new.user_id);
    end if;
  exception when others then
    raise warning 'notify_reaction: %', sqlerrm;
  end;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public._response_thread(rid uuid, uid uuid, wanted uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.notes%rowtype;
  s public.pages%rowtype;
  pid uuid;
begin
  select * into r from public.notes where id = rid;
  if r.id is null or r.page_id is null then
    return null;
  end if;
  if r.thread_group_id is not null then
    return r.thread_group_id;
  end if;
  select * into s from public.pages where id = r.page_id;
  if s.owner_id is null then
    return s.group_id;
  end if;
  if wanted is not null then
    if not exists (
      select 1 from public.page_placements p
       where p.page_id = s.id and p.group_id = wanted and p.shared
    ) or not exists (
      select 1 from public.group_members m
       where m.group_id = wanted and m.user_id = uid and m.left_at is null
    ) then
      raise exception 'You can''t respond here from that Pool.' using errcode = '42501';
    end if;
    return wanted;
  end if;
  if uid = s.owner_id then
    return null;
  end if;
  -- The first pool the writer joined where the record is shared; a current
  -- membership before a kept former one.
  select p.group_id into pid
    from public.page_placements p
    join public.group_members m on m.group_id = p.group_id and m.user_id = uid
   where p.page_id = s.id and p.shared
   order by (m.left_at is null) desc, m.joined_at, p.group_id
   limit 1;
  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.set_response_thread()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  writer uuid;
  owner uuid;
begin
  -- A reply's writer is author_id, a reaction's user_id; one function for both.
  writer := coalesce(to_jsonb(new) ->> 'author_id', to_jsonb(new) ->> 'user_id')::uuid;
  if tg_op = 'UPDATE' then
    if new.thread_closed is distinct from old.thread_closed
       or new.thread_group_id is distinct from old.thread_group_id then
      if not (
        coalesce(current_setting('weming.close_threads', true), '') = 'on'
        and new.thread_closed and not old.thread_closed and new.thread_group_id is null
      ) then
        raise exception 'a response stays in the pool it was written in' using errcode = '23514';
      end if;
    end if;
    return new;
  end if;
  -- A part removed by a hand-over (0061) takes no new response: no one is
  -- there to answer, and nothing would notify anyone.
  if exists (select 1 from public.notes where id = new.note_id and author_id is null) then
    raise exception 'This part was removed.' using errcode = '42501';
  end if;
  -- Only a pool's deletion closes a thread.
  new.thread_closed := false;
  new.thread_group_id := public._response_thread(new.note_id, writer, new.thread_group_id);
  if new.thread_group_id is null then
    select s.owner_id into owner
      from public.notes r join public.pages s on s.id = r.page_id
     where r.id = new.note_id;
    if owner is distinct from writer then
      raise exception 'A response on someone else''s record is written in one of its Pools.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.my_pages()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id from public.pages s where s.owner_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION private.my_notes()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id from public.notes r where r.author_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.response_readable(rid uuid, writer uuid, tp uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.can_read_responses(rid)
     and public.responder_visible(rid, writer)
     and (
       tp is null
       or writer = auth.uid()
       or exists (
         select 1 from public.notes r join public.pages s on s.id = r.page_id
          where r.id = rid and s.owner_id = auth.uid()
       )
       or (
         public.is_current_member(tp)
         and public.member_visible(tp, writer)
         and tp in (select p from public._note_groups(rid) p)
       )
     );
$function$;

CREATE OR REPLACE FUNCTION private.my_owned_groups()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id from public.groups p where auth.uid() is not null and p.owner_id = auth.uid();
$function$;

CREATE OR REPLACE FUNCTION public.close_group_threads()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform set_config('weming.close_threads', 'on', true);
  update public.note_replies
     set thread_closed = true, thread_group_id = null
   where thread_group_id = old.id;
  update public.note_reactions
     set thread_closed = true, thread_group_id = null
   where thread_group_id = old.id;
  perform set_config('weming.close_threads', '', true);
  return old;
end;
$function$;

CREATE OR REPLACE FUNCTION private.locked_notes()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select a.note_id from public.note_audience a where a.target_type = 'lock'
  union
  select r.id from public.notes r
    join public.note_audience a on a.note_id = r.parent_note_id and a.target_type = 'lock';
$function$;

CREATE OR REPLACE FUNCTION public.response_readable(rid uuid, writer uuid, tp uuid, closed boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when closed then
      auth.uid() is not null
      and (
        writer = auth.uid()
        or exists (
          select 1 from public.notes r join public.pages s on s.id = r.page_id
           where r.id = rid and s.owner_id = auth.uid()
        )
      )
    else public.response_readable(rid, writer, tp)
  end;
$function$;

CREATE OR REPLACE FUNCTION private.group_pages()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id from public.pages s
   where s.owner_id is null and s.group_id in (select private.my_groups())
  union
  select p.page_id
    from public.page_placements p
    join public.pages s on s.id = p.page_id
   where p.shared
     and p.group_id in (select private.my_groups())
     and (p.group_id, s.owner_id) in (select * from private.visible_members());
$function$;

CREATE OR REPLACE FUNCTION private.group_notes()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id
    from public.notes r
    join public.pages s on s.id = r.page_id
   where r.id not in (select private.locked_notes())
     and (
       (s.owner_id is null
         and s.group_id in (select private.my_groups())
         and (r.author_id is null
           or (s.group_id, r.author_id) in (select * from private.visible_members())))
       or (s.owner_id = r.author_id and s.id in (select private.group_pages()))
       or (r.thread_group_id is not null
         and s.owner_id is not null
         and (r.author_id is null
           or (r.thread_group_id, r.author_id) in (select * from private.visible_members()))
         and (
           s.owner_id = auth.uid()
           or (r.thread_group_id in (select private.my_groups())
             and (r.thread_group_id, s.owner_id) in (select * from private.visible_members())
             and exists (
               select 1 from public.page_placements p
                where p.page_id = s.id and p.group_id = r.thread_group_id and p.shared
             ))
         ))
       or (s.owner_id is null
         and r.author_id is not null
         and exists (
           select 1 from public.page_placements p
             join public.pages o on o.id = p.page_id
            where p.handed_to = s.id
              and o.owner_id = auth.uid()
              and r.created_at <= p.handed_at
         ))
     );
$function$;

CREATE OR REPLACE FUNCTION public._leave_member(pid uuid, uid uuid, keep boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sid uuid;
begin
  if keep is null then
    raise exception 'keep or remove must be chosen' using errcode = '22023';
  end if;
  if not keep then
    for sid in
      select distinct r.page_id
        from public.notes r
        join public.pages s on s.id = r.page_id
       where r.thread_group_id = pid and s.owner_id = uid
    loop
      perform public._hand_over_thread(sid, pid);
    end loop;
  end if;
  update public.group_members
     set left_at = now(), keep_on_leave = keep
   where group_id = pid and user_id = uid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.is_group_member_object(object_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.group_members m
     where m.group_id::text = object_name
       and m.user_id = auth.uid()
       and m.left_at is null
  );
$function$;

CREATE OR REPLACE FUNCTION public._leave_placeholder(rid uuid, target uuid, pid uuid, owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  holder uuid;
begin
  select occurred_on, created_at, written_on into r from public.notes where id = rid;
  perform set_config('weming.inherit_backfill', 'on', true);
  insert into public.notes (author_id, page_id, body, media, occurred_on, created_at, written_on)
  values (null, target, null, '{}', r.occurred_on, r.created_at, r.written_on)
  returning id into holder;
  perform set_config('weming.inherit_backfill', 'off', true);
  update public.note_replies
     set note_id = holder
   where note_id = rid and (pid is null or thread_group_id = pid) and author_id <> owner;
  update public.note_reactions
     set note_id = holder
   where note_id = rid and (pid is null or thread_group_id = pid) and user_id <> owner;
  update public.notifications
     set note_id = holder
   where note_id = rid and (pid is null or group_id = pid) and recipient_id <> owner;
end;
$function$;

CREATE OR REPLACE FUNCTION public._answered_by_others(rid uuid, pid uuid, owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.note_replies x
                  where x.note_id = rid and (pid is null or x.thread_group_id = pid)
                    and x.author_id <> owner)
      or exists (select 1 from public.note_reactions x
                  where x.note_id = rid and (pid is null or x.thread_group_id = pid)
                    and x.user_id <> owner);
$function$;

CREATE OR REPLACE FUNCTION public.join_group(p_token text, p_links jsonb, p_include_history boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid := public._invite_group(p_token);
begin
  if pid is null then
    raise exception 'This invite link is no longer valid.' using errcode = '42501';
  end if;

  if exists (select 1 from public.group_removed_members where group_id = pid and user_id = uid) then
    raise exception 'You can''t join this Pool.' using errcode = '42501';
  end if;

  -- Already here: joining again changes nothing (links live in settings).
  if exists (
    select 1 from public.group_members
     where group_id = pid and user_id = uid and left_at is null
  ) then
    return pid;
  end if;

  -- A former member comes back on their old row: rejoining is a new join, so
  -- they take the last column, and their kept-or-removed choice resets.
  insert into public.group_members (group_id, user_id, include_history)
  values (pid, uid, coalesce(p_include_history, false))
  on conflict (group_id, user_id) do update
     set left_at = null,
         keep_on_leave = null,
         joined_at = now(),
         include_history = excluded.include_history;

  -- Joining asks nothing about lanes (2026-10-26) and places nothing:
  -- "include my earlier records" is retired with join-time matching (0033).
  perform public._set_links(pid, uid, p_links);

  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.hand_over_on_account_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  rec record;
begin
  for rec in
    select distinct r.page_id, r.thread_group_id
      from public.notes r
      join public.pages s on s.id = r.page_id
     where s.owner_id = old.id and r.thread_group_id is not null
  loop
    perform public._hand_over_thread(rec.page_id, rec.thread_group_id);
  end loop;
  -- My ripples on joint records go with me; what others said to them stays,
  -- on a placeholder in each one's place.
  for rec in
    select r.id, r.page_id
      from public.notes r
      join public.pages s on s.id = r.page_id
     where r.author_id = old.id and s.owner_id is null and r.parent_note_id is null
       and public._answered_by_others(r.id, null, old.id)
  loop
    perform public._leave_placeholder(rec.id, rec.page_id, null, old.id);
  end loop;
  -- Likewise my side of someone else's record, in its pool thread (0065).
  for rec in
    select r.id
      from public.notes r
      join public.pages s on s.id = r.page_id
     where r.author_id = old.id and r.thread_group_id is not null
       and s.owner_id is not null and s.owner_id <> old.id
       and r.parent_note_id is null
       and public._answered_by_others(r.id, null, old.id)
  loop
    perform public._leave_thread_placeholder(rec.id, old.id);
  end loop;
  -- A joint record I started that holds nothing of anyone else's goes with
  -- me; one others wrote in stays, opened by no one (created_by set null).
  delete from public.pages s
   where s.owner_id is null and s.created_by = old.id
     and not exists (select 1 from public.notes r
                      where r.page_id = s.id and r.author_id is distinct from old.id);
  return old;
end;
$function$;

CREATE OR REPLACE FUNCTION public._leave_thread_placeholder(rid uuid, owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  holder uuid;
begin
  select page_id, thread_group_id, occurred_on, created_at, written_on into r
    from public.notes where id = rid;
  perform set_config('weming.inherit_backfill', 'on', true);
  insert into public.notes
    (author_id, page_id, thread_group_id, body, media, occurred_on, created_at, written_on)
  values (null, r.page_id, r.thread_group_id, null, '{}', r.occurred_on, r.created_at, r.written_on)
  returning id into holder;
  perform set_config('weming.inherit_backfill', 'off', true);
  update public.note_replies set note_id = holder
   where note_id = rid and author_id <> owner;
  update public.note_reactions set note_id = holder
   where note_id = rid and user_id <> owner;
  update public.notifications set note_id = holder
   where note_id = rid and recipient_id <> owner;
end;
$function$;

CREATE OR REPLACE FUNCTION public.account_deletion_preview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  return jsonb_build_object(
    'records', (select count(*) from public.pages where owner_id = uid),
    'notes', (select count(*) from public.notes where author_id = uid),
    'replies', (select count(*) from public.note_replies where author_id = uid),
    'reactions', (select count(*) from public.note_reactions where user_id = uid),
    'photos', (select coalesce(sum(cardinality(media)), 0) from public.notes where author_id = uid),
    'categories', (select count(*) from public.my_categories where user_id = uid),
    'groups', coalesce((
      select jsonb_agg(jsonb_build_object(
               'group_id', p.id,
               'name', p.name,
               'heir_id', h.heir,
               'heir_name', pr.display_name
             ) order by p.name)
        from public.groups p
        cross join lateral (select public._group_heir(p.id, uid) as heir) h
        left join public.profiles pr on pr.id = h.heir
       where p.owner_id = uid
    ), '[]'::jsonb)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.delete_my_account()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  heir uuid;
  handed jsonb := '[]'::jsonb;
  torn jsonb := '[]'::jsonb;
  photos jsonb := '[]'::jsonb;
  photo text;
  joints uuid[];
  counts jsonb;
  n integer;
begin
  if not exists (select 1 from public.profiles where id = uid) then
    return jsonb_build_object('deleted', false, 'counts', '{}'::jsonb,
                              'handed', handed, 'torn', torn, 'pool_photos', photos);
  end if;

  -- The pools I own: handed on, or torn down while my words are still here
  -- to go back with everyone else's.
  for pid in select id from public.groups where owner_id = uid order by created_at for update loop
    heir := public._group_heir(pid, uid);
    if heir is not null then
      update public.groups set owner_id = heir where id = pid;
      handed := handed || jsonb_build_object('group_id', pid, 'owner_id', heir);
    else
      select photo_path into photo from public.groups where id = pid;
      if photo is not null then photos := photos || to_jsonb(photo); end if;
      perform public._teardown_group(pid);
      torn := torn || to_jsonb(pid);
    end if;
  end loop;

  -- What is mine, counted before it goes (the cascade from profiles).
  counts := jsonb_build_object(
    'pages', (select count(*) from public.pages where owner_id = uid),
    'notes', (select count(*) from public.notes where author_id = uid),
    'note_replies', (select count(*) from public.note_replies where author_id = uid),
    'note_reactions', (select count(*) from public.note_reactions where user_id = uid),
    'note_views', (select count(*) from public.note_views where viewer_id = uid),
    'my_categories', (select count(*) from public.my_categories where user_id = uid),
    'home_filing', (select count(*) from public.home_filing where user_id = uid),
    'board_layouts', (select count(*) from public.board_layouts where user_id = uid),
    'category_mappings', (select count(*) from public.category_mappings where user_id = uid),
    'joint_invitees', (select count(*) from public.joint_invitees where user_id = uid),
    'group_members', (select count(*) from public.group_members where user_id = uid),
    'group_removed_members', (select count(*) from public.group_removed_members where user_id = uid),
    'member_group_settings', (select count(*) from public.member_group_settings where user_id = uid),
    'member_notification_prefs', (select count(*) from public.member_notification_prefs where user_id = uid),
    'my_theme_settings', (select count(*) from public.my_theme_settings where user_id = uid),
    'notification_settings', (select count(*) from public.notification_settings where user_id = uid),
    'notifications', (select count(*) from public.notifications where recipient_id = uid or actor_id = uid),
    'push_subscriptions', (select count(*) from public.push_subscriptions where user_id = uid),
    'sessions', (select count(*) from public.sessions where owner_id = uid),
    'lists', (select count(*) from public.lists where owner_id = uid),
    'list_members', (select count(*) from public.list_members where member_id = uid),
    'links', (select count(*) from public.links where user_a = uid or user_b = uid)
  );

  -- The joint records I wrote on, to see which are left with nothing.
  select array_agg(distinct r.page_id) into joints
    from public.notes r
    join public.pages s on s.id = r.page_id
   where r.author_id = uid and s.owner_id is null;

  -- Kept as set null otherwise: the links I made go with me.
  delete from public.group_invites where created_by = uid;
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('group_invites', n);

  -- The rest is the cascade, after the hand-over trigger (0061) has run.
  delete from public.profiles where id = uid;
  counts := counts || jsonb_build_object('profiles', 1);

  -- A joint record left with no ripples at all goes; one holding a
  -- placeholder others answered stays.
  delete from public.pages s
   where s.id = any(coalesce(joints, '{}'))
     and s.owner_id is null
     and not exists (select 1 from public.notes r where r.page_id = s.id);
  get diagnostics n = row_count;
  counts := counts || jsonb_build_object('empty_joint_splashes', n);

  return jsonb_build_object('deleted', true, 'counts', counts,
                            'handed', handed, 'torn', torn, 'pool_photos', photos);
end;
$function$;

CREATE OR REPLACE FUNCTION public.invite_members(p_token text)
 RETURNS TABLE(display_name text, avatar_path text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select pr.display_name, pr.avatar_path
    from public.group_members m
    join public.profiles pr on pr.id = m.user_id
   where m.group_id = public._invite_group(p_token)
     and m.left_at is null
   order by m.joined_at;
$function$;

CREATE OR REPLACE FUNCTION public.record_invite_open(p_token text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.invite_opens (group_id, user_id)
  select i.group_id, auth.uid()
    from public.group_invites i
   where auth.uid() is not null
     and i.token = p_token
     and i.revoked_at is null
     and i.expires_at > now()
     and not exists (
       select 1 from public.group_members m
        where m.group_id = i.group_id and m.user_id = auth.uid() and m.left_at is null
     )
  on conflict do nothing;
$function$;

CREATE OR REPLACE FUNCTION public.count_invite_link_open(p_token text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.invite_link_opens (invite_id)
  select i.id from public.group_invites i where i.token = p_token;
$function$;

CREATE OR REPLACE FUNCTION public.admin_groups()
 RETURNS TABLE(group_id uuid, name text, created_at timestamp with time zone, owner_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select p.id, p.name, p.created_at, p.owner_id from public.groups p; $function$;
revoke all on function public.admin_groups() from public, anon, authenticated, service_role;
grant execute on function public.admin_groups() to service_role;

CREATE OR REPLACE FUNCTION public.admin_group_people(p_group uuid DEFAULT NULL::uuid)
 RETURNS TABLE(group_id uuid, user_id uuid, display_name text, invited_at timestamp with time zone, joined_at timestamp with time zone, left_at timestamp with time zone, is_owner boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select group_id, user_id, display_name, invited_at, joined_at, left_at, is_owner
        from analytics.group_people where p_group is null or group_id = p_group; $function$;
revoke all on function public.admin_group_people(p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_group_people(p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.admin_group_events(p_group uuid DEFAULT NULL::uuid)
 RETURNS TABLE(group_id uuid, user_id uuid, kind text, at timestamp with time zone, page_id uuid, has_media boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select group_id, user_id, kind, at, page_id, has_media from analytics.group_events where p_group is null or group_id = p_group; $function$;
revoke all on function public.admin_group_events(p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_group_events(p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.admin_app_opens(p_users uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(id uuid, user_id uuid, started_at timestamp with time zone, platform text, kind text, notification_group_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select id, user_id, started_at, platform, kind, notification_group_id
        from analytics.app_open_kinds where p_users is null or user_id = any (p_users); $function$;
revoke all on function public.admin_app_opens(p_users uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.admin_app_opens(p_users uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.set_category_links(p_group uuid, p_links jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
begin
  perform public._set_links(p_group, uid, p_links);
end;
$function$;
revoke all on function public.set_category_links(p_group uuid, p_links jsonb) from public, anon, authenticated, service_role;
grant execute on function public.set_category_links(p_group uuid, p_links jsonb) to authenticated;
grant execute on function public.set_category_links(p_group uuid, p_links jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.create_invite(p_group uuid)
 RETURNS TABLE(token text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
begin
  return query
  insert into public.group_invites (group_id, token, created_by)
  values (
    p_group,
    -- 24 bytes is 32 base64 characters, no padding; made URL-safe.
    translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'),
    uid
  )
  returning group_invites.token, group_invites.expires_at;
end;
$function$;
revoke all on function public.create_invite(p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_invite(p_group uuid) to authenticated;
grant execute on function public.create_invite(p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.invite_preview(p_token text)
 RETURNS TABLE(group_name text, member_initials text[])
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid;
begin
  perform public._require_uid();
  pid := public._invite_group(p_token);
  if pid is null then
    return; -- no rows: "This invite link is no longer valid."
  end if;

  return query
  select p.name,
         coalesce(array(
           -- The app's initialsOf: two letters of one word, else the first
           -- letter of each of the first two. By code point, not grapheme.
           select upper(case
                    when array_length(w.words, 1) is null then ''
                    when array_length(w.words, 1) = 1 then left(w.words[1], 2)
                    else left(w.words[1], 1) || left(w.words[2], 1)
                  end)
             from public.group_members m
             join public.profiles pr on pr.id = m.user_id
             cross join lateral (
               select regexp_split_to_array(btrim(pr.display_name), '\s+') as words
             ) w
            where m.group_id = pid and m.left_at is null
            order by m.joined_at
         ), '{}')
    from public.groups p
   where p.id = pid;
end;
$function$;
revoke all on function public.invite_preview(p_token text) from public, anon, authenticated, service_role;
grant execute on function public.invite_preview(p_token text) to authenticated;
grant execute on function public.invite_preview(p_token text) to service_role;

CREATE OR REPLACE FUNCTION public.leave_group(p_group uuid, p_keep boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
begin
  if exists (select 1 from public.groups where id = p_group and owner_id = uid) then
    raise exception 'The owner can''t leave. Make someone else the owner first.'
      using errcode = '42501';
  end if;
  perform public._leave_member(p_group, uid, p_keep);
end;
$function$;
revoke all on function public.leave_group(p_group uuid, p_keep boolean) from public, anon, authenticated, service_role;
grant execute on function public.leave_group(p_group uuid, p_keep boolean) to authenticated;
grant execute on function public.leave_group(p_group uuid, p_keep boolean) to service_role;

CREATE OR REPLACE FUNCTION public.delete_joint_page(p_page uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  others integer;
begin
  select group_id into pid
    from public.pages
   where id = p_page and owner_id is null
   for update;
  if pid is null then
    raise exception 'no such joint splash' using errcode = 'P0002';
  end if;
  perform public._require_member(pid);

  select count(*) into others
    from public.notes
   where page_id = p_page and author_id is distinct from uid;
  if others > 0 then
    raise exception 'This splash holds % ripple% by other members.', others,
      case when others = 1 then '' else 's' end
      using errcode = '42501';
  end if;

  delete from public.pages where id = p_page;
end;
$function$;
revoke all on function public.delete_joint_page(p_page uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_joint_page(p_page uuid) to authenticated;
grant execute on function public.delete_joint_page(p_page uuid) to service_role;

CREATE OR REPLACE FUNCTION public.create_own_group_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text DEFAULT NULL::text, p_declared_start date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
  sid uuid;
begin
  if not exists (select 1 from public.group_categories where id = p_group_category and group_id = p_group) then
    raise exception 'pool lane is not in this pool' using errcode = '42501';
  end if;

  insert into public.pages (id, owner_id, own_group_id, title, icon, declared_start)
  values (
    coalesce(p_id, gen_random_uuid()),
    uid,
    p_group,
    coalesce(btrim(p_title), ''),
    nullif(btrim(coalesce(p_icon, '')), ''),
    p_declared_start
  )
  returning id into sid;

  insert into public.page_placements (page_id, group_id, group_category_id, shared)
  values (sid, p_group, p_group_category, true);
  return sid;
end;
$function$;
revoke all on function public.create_own_group_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date) from public, anon, authenticated, service_role;
grant execute on function public.create_own_group_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date) to authenticated;
grant execute on function public.create_own_group_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date) to service_role;

CREATE OR REPLACE FUNCTION public.rename_group(p_group uuid, p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member(p_group);
  update public.groups set name = btrim(p_name) where id = p_group;
end;
$function$;
revoke all on function public.rename_group(p_group uuid, p_name text) from public, anon, authenticated, service_role;
grant execute on function public.rename_group(p_group uuid, p_name text) to authenticated;
grant execute on function public.rename_group(p_group uuid, p_name text) to service_role;

CREATE OR REPLACE FUNCTION public.create_group(p_name text, p_kind group_kind, p_categories jsonb, p_include_history boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  category jsonb;
  ord bigint;
  plid uuid;
  links jsonb := '[]'::jsonb;
begin
  if p_categories is null or jsonb_typeof(p_categories) <> 'array'
     or jsonb_array_length(p_categories) not between 1 and 12 then
    raise exception 'a pool needs between 1 and 12 lanes' using errcode = '22023';
  end if;

  insert into public.groups (name, kind, visibility, owner_id)
  values (btrim(p_name), p_kind, 'private', uid)
  returning id into pid;

  insert into public.group_members (group_id, user_id, include_history)
  values (pid, uid, coalesce(p_include_history, false));

  for category, ord in select * from jsonb_array_elements(p_categories) with ordinality loop
    insert into public.group_categories (group_id, name, icon, description, position)
    values (
      pid,
      btrim(category ->> 'name'),
      nullif(btrim(coalesce(category ->> 'icon', '')), ''),
      nullif(btrim(coalesce(category ->> 'description', '')), ''),
      ord - 1
    )
    returning id into plid;
    links := links || jsonb_build_array(jsonb_build_object(
      'group_category_id', plid,
      'my_category_id', category ->> 'my_category_id',
      'direction', category ->> 'direction'
    ));
  end loop;

  -- Links made here are advanced links like any other (0033); nothing
  -- earlier is placed.
  perform public._set_links(pid, uid, links);

  return pid;
end;
$function$;
revoke all on function public.create_group(p_name text, p_kind group_kind, p_categories jsonb, p_include_history boolean) from public, anon, authenticated, service_role;
grant execute on function public.create_group(p_name text, p_kind group_kind, p_categories jsonb, p_include_history boolean) to authenticated;
grant execute on function public.create_group(p_name text, p_kind group_kind, p_categories jsonb, p_include_history boolean) to service_role;

CREATE OR REPLACE FUNCTION public.delete_group(p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  owned_by uuid;
begin
  select owner_id into owned_by from public.groups where id = p_group for update;
  if not found then
    raise exception 'no such pool' using errcode = 'P0002';
  end if;
  if owned_by is null or owned_by <> uid then
    raise exception 'Only the Pool''s owner can delete it.' using errcode = '42501';
  end if;
  perform public._require_member(p_group);
  if exists (
    select 1 from public.group_members
     where group_id = p_group and user_id <> uid and left_at is null
  ) then
    raise exception 'Remove everyone else or transfer ownership first.' using errcode = '42501';
  end if;
  perform public._teardown_group(p_group);
end;
$function$;
revoke all on function public.delete_group(p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_group(p_group uuid) to authenticated;
grant execute on function public.delete_group(p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.page_to_mine(p_page uuid, p_my_category uuid, p_place_on uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, group_id, group_category_id, own_group_id into s
    from public.pages where id = p_page;
  if not found then
    raise exception 'that splash is gone' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.my_categories where id = p_my_category and user_id = uid) then
    raise exception 'that lane is not yours' using errcode = '42501';
  end if;

  if s.owner_id is not null and s.own_group_id is not null and s.owner_id = uid then
    -- My pool record (0056): it keeps every placement and its With there,
    -- so members' sides keep the placement they hang off (0035's refusal
    -- guarded the drop this no longer makes); it takes a lane of mine and
    -- stops being held to its pool.
    perform set_config('weming.reshape', 'on', true);
    update public.pages
       set own_group_id = null,
           declared_category_id = p_my_category,
           pinned_at = null
     where id = p_page;
    perform set_config('weming.reshape', 'off', true);
    return;
  end if;

  -- A joint record: 0035's, unchanged.
  if s.owner_id is null then
    pid := s.group_id;
    perform public._require_member(pid);
    perform public._require_only_mine(p_page, uid);
  else
    raise exception 'only a joint record or your pool record becomes yours this way'
      using errcode = '42501';
  end if;

  perform set_config('weming.reshape', 'on', true);
  delete from public.page_placements where page_id = p_page;
  delete from public.joint_invitees where page_id = p_page and group_id is null;
  update public.pages
     set owner_id = uid,
         group_id = null,
         group_category_id = null,
         own_group_id = null,
         declared_category_id = p_my_category,
         pinned_at = null,
         joint_invite_all = false
   where id = p_page;
  if p_place_on is not null then
    perform public._place_on(p_page, uid, p_my_category, p_place_on);
  end if;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;
revoke all on function public.page_to_mine(p_page uuid, p_my_category uuid, p_place_on uuid) from public, anon, authenticated, service_role;
grant execute on function public.page_to_mine(p_page uuid, p_my_category uuid, p_place_on uuid) to authenticated;
grant execute on function public.page_to_mine(p_page uuid, p_my_category uuid, p_place_on uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_group_photo(p_group uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member(p_group);
  if p_on then
    if not exists (
      select 1 from storage.objects where bucket_id = 'pool-photos' and name = p_group::text
    ) then
      raise exception 'no photo was uploaded for this pool' using errcode = 'P0002';
    end if;
    update public.groups
       set photo_path = p_group::text, photo_version = coalesce(photo_version, 0) + 1
     where id = p_group;
  else
    update public.groups set photo_path = null, photo_version = null where id = p_group;
  end if;
end;
$function$;
revoke all on function public.set_group_photo(p_group uuid, p_on boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_group_photo(p_group uuid, p_on boolean) to authenticated;
grant execute on function public.set_group_photo(p_group uuid, p_on boolean) to service_role;

CREATE OR REPLACE FUNCTION public.move_group_page(p_page uuid, p_group_category uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, group_id, own_group_id into s
    from public.pages where id = p_page;
  if not found then
    raise exception 'that splash is gone' using errcode = 'P0002';
  end if;

  if s.owner_id is null then
    pid := s.group_id;
  elsif s.own_group_id is not null then
    if s.owner_id <> uid then
      raise exception 'only its author moves a Just-mine splash' using errcode = '42501';
    end if;
    pid := s.own_group_id;
  else
    raise exception 'only a pool''s own splash moves among its lanes' using errcode = '42501';
  end if;
  perform public._require_member(pid);

  if not exists (select 1 from public.group_categories where id = p_group_category and group_id = pid) then
    raise exception 'that lane is not in this pool' using errcode = '42501';
  end if;

  if s.owner_id is null then
    -- Its ripples follow by inheritance: nothing of theirs to re-file.
    update public.pages set group_category_id = p_group_category where id = p_page;
  else
    update public.page_placements
       set group_category_id = p_group_category, updated_at = now()
     where page_id = p_page and group_id = pid;
  end if;
end;
$function$;
revoke all on function public.move_group_page(p_page uuid, p_group_category uuid) from public, anon, authenticated, service_role;
grant execute on function public.move_group_page(p_page uuid, p_group_category uuid) to authenticated;
grant execute on function public.move_group_page(p_page uuid, p_group_category uuid) to service_role;

CREATE OR REPLACE FUNCTION public.add_reply(p_note uuid, p_body text, p_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  if not public.can_respond(p_note) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  insert into public.note_replies (id, note_id, author_id, body)
  values (coalesce(p_id, gen_random_uuid()), p_note, uid, btrim(coalesce(p_body, '')))
  returning id into rid;
  return rid;
end;
$function$;
revoke all on function public.add_reply(p_note uuid, p_body text, p_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.add_reply(p_note uuid, p_body text, p_id uuid) to authenticated;
grant execute on function public.add_reply(p_note uuid, p_body text, p_id uuid) to service_role;

CREATE OR REPLACE FUNCTION public.note_replies_for(p_notes uuid[])
 RETURNS TABLE(id uuid, note_id uuid, author_id uuid, body text, created_at timestamp with time zone, edited_at timestamp with time zone, hidden boolean, former boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id,
         r.note_id,
         r.author_id,
         case when r.hidden_at is null
                or r.author_id = auth.uid()
                or public.note_author(r.note_id) = auth.uid()
              then r.body end,
         r.created_at,
         r.edited_at,
         r.hidden_at is not null,
         public.responder_former(r.note_id, r.author_id)
    from public.note_replies r
   where r.note_id = any(p_notes)
     and public.response_readable(r.note_id, r.author_id, r.thread_group_id, r.thread_closed)
     -- From no pool: to its writer, the record's owner, alone (H77).
     and (r.thread_group_id is not null or r.thread_closed or r.author_id = auth.uid())
   order by r.created_at, r.id;
$function$;
revoke all on function public.note_replies_for(p_notes uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.note_replies_for(p_notes uuid[]) to authenticated;
grant execute on function public.note_replies_for(p_notes uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.set_page_category(p_page uuid, p_my_category uuid, p_place_on uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.pages
     where id = p_page and owner_id = uid and own_group_id is null
  ) then
    raise exception 'only your own splash changes lane this way' using errcode = '42501';
  end if;
  if p_my_category is not null
     and not exists (select 1 from public.my_categories where id = p_my_category and user_id = uid) then
    raise exception 'that lane is not yours' using errcode = '42501';
  end if;

  -- Sharing is per record (0033): every placement stays where it is.
  update public.pages set declared_category_id = p_my_category where id = p_page;
  if p_place_on is not null then
    perform public._place_on(p_page, uid, p_my_category, p_place_on);
  end if;
end;
$function$;
revoke all on function public.set_page_category(p_page uuid, p_my_category uuid, p_place_on uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_page_category(p_page uuid, p_my_category uuid, p_place_on uuid) to authenticated;
grant execute on function public.set_page_category(p_page uuid, p_my_category uuid, p_place_on uuid) to service_role;

CREATE OR REPLACE FUNCTION public.add_joint_invitees(p_page uuid, p_users uuid[], p_everyone boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid := public._joint_group(p_page);
begin
  if pid is null then
    raise exception 'only a joint record is together' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  if exists (
    select 1 from unnest(coalesce(p_users, '{}'::uuid[])) u
     where not exists (
       select 1 from public.group_members
        where group_id = pid and user_id = u and left_at is null
     )
  ) then
    raise exception 'Only members of this Pool can be together here.' using errcode = '42501';
  end if;
  insert into public.joint_invitees (page_id, user_id)
  select p_page, u from unnest(coalesce(p_users, '{}'::uuid[])) u
  on conflict do nothing;
  if coalesce(p_everyone, false) then
    update public.pages set joint_invite_all = true
     where id = p_page and not joint_invite_all;
  end if;
end;
$function$;
revoke all on function public.add_joint_invitees(p_page uuid, p_users uuid[], p_everyone boolean) from public, anon, authenticated, service_role;
grant execute on function public.add_joint_invitees(p_page uuid, p_users uuid[], p_everyone boolean) to authenticated;
grant execute on function public.add_joint_invitees(p_page uuid, p_users uuid[], p_everyone boolean) to service_role;

CREATE OR REPLACE FUNCTION public.transfer_group_owner(p_group uuid, p_to uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_owner(p_group);
begin
  if p_to is null or p_to = uid or not exists (
    select 1 from public.group_members
     where group_id = p_group and user_id = p_to and left_at is null
  ) then
    raise exception 'Pick someone who is in this Pool.' using errcode = '22023';
  end if;
  update public.groups set owner_id = p_to where id = p_group;
  -- In-app only: written as already pushed, so the dispatcher never claims it.
  insert into public.notifications (recipient_id, type, group_id, actor_id, pushed_at)
  values (p_to, 'owner', p_group, uid, now());
end;
$function$;
revoke all on function public.transfer_group_owner(p_group uuid, p_to uuid) from public, anon, authenticated, service_role;
grant execute on function public.transfer_group_owner(p_group uuid, p_to uuid) to authenticated;
grant execute on function public.transfer_group_owner(p_group uuid, p_to uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_group_invite_all(p_group uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member(p_group);
  update public.groups set invite_all_by_default = coalesce(p_on, false) where id = p_group;
end;
$function$;
revoke all on function public.set_group_invite_all(p_group uuid, p_on boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_group_invite_all(p_group uuid, p_on boolean) to authenticated;
grant execute on function public.set_group_invite_all(p_group uuid, p_on boolean) to service_role;

CREATE OR REPLACE FUNCTION public.joint_together(p_pages uuid[])
 RETURNS TABLE(page_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id, m.user_id
    from public.pages s
    join public.group_members m on m.group_id = s.group_id and m.left_at is null
   where s.id = any (p_pages)
     and s.owner_id is null
     and public.is_current_member(s.group_id)
     and (
       s.joint_invite_all
       or exists (
         select 1 from public.joint_invitees i
          where i.page_id = s.id and i.group_id is null and i.user_id = m.user_id
       )
     );
$function$;
revoke all on function public.joint_together(p_pages uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.joint_together(p_pages uuid[]) to authenticated;
grant execute on function public.joint_together(p_pages uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public._teardown_group(p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  the_group public.groups%rowtype;
  grp record;
  shell record;
  writer uuid;
  category_name text;
  n integer;
  cid uuid;
  made jsonb := '{}'::jsonb;
  sid uuid;
  rec_id uuid;
begin
  select * into the_group from public.groups where id = p_group for update;
  if the_group.id is null then
    raise exception 'no such pool' using errcode = 'P0002';
  end if;
  perform set_config('weming.pool_teardown', 'on', true);

  -- One lane per author per pool lane that holds anything of theirs with no
  -- lane of theirs to go to: pool records, joint ripples whose pool lane has
  -- no home lane of theirs (0033), and members' ripples on someone's record
  -- shared here, likewise (0035).
  for grp in
    select x.author, l.id as group_category_id, l.name, l.icon
      from (
        select s.owner_id as author, sp.group_category_id
          from public.pages s
          join public.page_placements sp on sp.page_id = s.id and sp.group_id = p_group
         where s.own_group_id = p_group
           and not exists (select 1 from public.home_filing f
                            where f.user_id = s.owner_id and f.page_id = s.id)
        union
        select r.author_id, s.group_category_id
          from public.notes r
          join public.pages s on s.id = r.page_id
         where s.group_id = p_group and s.owner_id is null
           and r.author_id is not null
           and public._home_category_for(s.id, r.author_id) is null
           and not exists (select 1 from public.home_filing f
                            where f.user_id = r.author_id and f.page_id = s.id)
        union
        select r.author_id, sp.group_category_id
          from public.notes r
          join public.page_placements sp
            on sp.page_id = r.page_id and sp.group_id = r.thread_group_id
         where r.thread_group_id = p_group
           and not exists (select 1 from public.home_filing f
                            where f.user_id = r.author_id and f.page_id = r.page_id)
           and not exists (
             select 1 from public.category_mappings m
              where m.user_id = r.author_id and m.group_category_id = sp.group_category_id and m.is_home
           )
      ) x
      join public.group_categories l on l.id = x.group_category_id
  loop
    category_name := grp.name;
    if exists (select 1 from public.my_categories where user_id = grp.author and name = category_name) then
      category_name := grp.name || ' (' || the_group.name || ')';
      n := 2;
      while exists (select 1 from public.my_categories where user_id = grp.author and name = category_name) loop
        category_name := grp.name || ' (' || the_group.name || ' ' || n || ')';
        n := n + 1;
      end loop;
    end if;
    insert into public.my_categories (user_id, name, icon, position)
    values (
      grp.author,
      category_name,
      grp.icon,
      coalesce((select max(position) + 1 from public.my_categories where user_id = grp.author), 0)
    )
    returning id into cid;
    made := made || jsonb_build_object(grp.author || ':' || grp.group_category_id, cid);
  end loop;

  -- Pool records (once Just mine): into that lane.
  for grp in
    select s.id, s.owner_id as author, sp.group_category_id, l.name, l.icon
      from public.pages s
      join public.page_placements sp on sp.page_id = s.id and sp.group_id = p_group
      join public.group_categories l on l.id = sp.group_category_id
     where s.own_group_id = p_group
  loop
    cid := coalesce(
      (select f.my_category_id from public.home_filing f
        where f.user_id = grp.author and f.page_id = grp.id),
      (made ->> (grp.author || ':' || grp.group_category_id))::uuid
    );
    update public.pages set own_group_id = null, declared_category_id = cid where id = grp.id;
    insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
    values (grp.id, the_group.name, grp.name, grp.icon);
  end loop;

  -- Joint splashes: each author's ripples become one post of theirs, with
  -- the joint splash's title, icon and range.
  for shell in
    select s.*, l.name as category_name, l.icon as category_icon
      from public.pages s
      join public.group_categories l on l.id = s.group_category_id
     where s.group_id = p_group and s.owner_id is null
  loop
    for writer in
      select distinct author_id from public.notes
       where page_id = shell.id and author_id is not null
    loop
      cid := coalesce(
        (select f.my_category_id from public.home_filing f
          where f.user_id = writer and f.page_id = shell.id),
        public._home_category_for(shell.id, writer),
        (made ->> (writer || ':' || shell.group_category_id))::uuid
      );
      insert into public.pages
        (owner_id, title, icon, declared_start, declared_end, declared_category_id, created_at)
      values (
        writer,
        shell.title,
        shell.icon,
        shell.declared_start,
        shell.declared_end,
        cid,
        (select min(created_at) from public.notes where page_id = shell.id and author_id = writer)
      )
      returning id into sid;
      update public.notes set page_id = sid where page_id = shell.id and author_id = writer;
      insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
      values (sid, the_group.name, shell.category_name, shell.category_icon);
    end loop;
    delete from public.pages where id = shell.id;
  end loop;

  -- Members' ripples on records shared here (0035, Yoonji, in the session):
  -- back to each author as a post of one per (record, author), titled like
  -- the record, in the lane made above (or their home lane). The record
  -- loses this placement with the pool, as any shared record does.
  for rec_id in
    select distinct page_id from public.notes where thread_group_id = p_group
  loop
    perform public._detach_thread(rec_id, p_group, made);
  end loop;

  -- Shared splashes: untouched, but for where they came from.
  insert into public.page_origins (page_id, group_name, group_category_name, group_category_icon)
  select sp.page_id,
         coalesce(sp.origin_group_name, the_group.name),
         coalesce(sp.origin_group_category_name, l.name),
         coalesce(sp.origin_group_category_icon, l.icon)
    from public.page_placements sp
    join public.group_categories l on l.id = sp.group_category_id
   where sp.group_id = p_group
     and sp.shared
     and not exists (select 1 from public.page_origins o where o.page_id = sp.page_id
                      and o.group_name = the_group.name and o.recorded_at = now());

  delete from public.groups where id = p_group;
end;
$function$;
revoke all on function public._teardown_group(p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public._teardown_group(p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.admin_notifications()
 RETURNS TABLE(notification_id uuid, user_id uuid, group_id uuid, type text, delivered_at timestamp with time zone, clicked_at timestamp with time zone, influenced_open_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select notification_id, user_id, group_id, type, delivered_at, clicked_at, influenced_open_at
        from analytics.notification_outcomes; $function$;
revoke all on function public.admin_notifications() from public, anon, authenticated, service_role;
grant execute on function public.admin_notifications() to service_role;

CREATE OR REPLACE FUNCTION public.admin_invite_link_visits()
 RETURNS TABLE(group_id uuid, opened_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select group_id, opened_at from analytics.invite_link_visits; $function$;
revoke all on function public.admin_invite_link_visits() from public, anon, authenticated, service_role;
grant execute on function public.admin_invite_link_visits() to service_role;

CREATE OR REPLACE FUNCTION public.create_together_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
  sid uuid;
begin
  if not exists (select 1 from public.group_categories where id = p_group_category and group_id = p_group) then
    raise exception 'pool lane is not in this pool' using errcode = '42501';
  end if;

  insert into public.pages
    (id, owner_id, group_id, group_category_id, created_by, title, icon, declared_start, joint_invite_all)
  values (
    coalesce(p_id, gen_random_uuid()),
    null,
    p_group,
    p_group_category,
    uid,
    coalesce(btrim(p_title), ''),
    nullif(btrim(coalesce(p_icon, '')), ''),
    p_declared_start,
    coalesce(p_invite_all, false)
  )
  returning id into sid;
  insert into public.joint_invitees (page_id, user_id) values (sid, uid);
  return sid;
end;
$function$;
revoke all on function public.create_together_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean) from public, anon, authenticated, service_role;
grant execute on function public.create_together_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean) to authenticated;
grant execute on function public.create_together_page(p_id uuid, p_group uuid, p_group_category uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean) to service_role;

CREATE OR REPLACE FUNCTION public.page_to_together(p_page uuid, p_group_category uuid, p_invite_all boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, own_group_id into s from public.pages where id = p_page;
  if not found then
    raise exception 'that splash is gone' using errcode = 'P0002';
  end if;
  if s.owner_id is distinct from uid then
    raise exception 'only its author makes a splash joint' using errcode = '42501';
  end if;
  select group_id into pid from public.group_categories where id = p_group_category;
  if pid is null then
    raise exception 'no such pool lane' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  if s.own_group_id is not null and s.own_group_id <> pid then
    raise exception 'a pool record stays in its pool' using errcode = '42501';
  end if;
  perform public._require_only_mine(p_page, uid);

  perform set_config('weming.reshape', 'on', true);
  -- Every pool it was shared to lets go of it; a joint splash is the pool's own.
  delete from public.page_placements where page_id = p_page;
  delete from public.page_origins where page_id = p_page;
  update public.pages
     set owner_id = null,
         own_group_id = null,
         group_id = pid,
         group_category_id = p_group_category,
         created_by = uid,
         declared_category_id = null,
         session_id = null,
         pinned_at = null,
         joint_invite_all = coalesce(p_invite_all, false)
   where id = p_page;
  insert into public.joint_invitees (page_id, user_id) values (p_page, uid)
  on conflict do nothing;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;
revoke all on function public.page_to_together(p_page uuid, p_group_category uuid, p_invite_all boolean) from public, anon, authenticated, service_role;
grant execute on function public.page_to_together(p_page uuid, p_group_category uuid, p_invite_all boolean) to authenticated;
grant execute on function public.page_to_together(p_page uuid, p_group_category uuid, p_invite_all boolean) to service_role;

CREATE OR REPLACE FUNCTION public.admin_user_events(p_user uuid DEFAULT NULL::uuid)
 RETURNS TABLE(user_id uuid, group_id uuid, kind text, at timestamp with time zone, page_id uuid, has_media boolean, item_key text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select user_id, group_id, kind, at, page_id, has_media, item_key
    from analytics.user_events where p_user is null or user_id = p_user;
$function$;
revoke all on function public.admin_user_events(p_user uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_user_events(p_user uuid) to service_role;

CREATE OR REPLACE FUNCTION public.admin_user_records(p_user uuid DEFAULT NULL::uuid)
 RETURNS TABLE(user_id uuid, page_id uuid, created_at timestamp with time zone, is_home boolean, group_count integer, has_media boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select user_id, page_id, created_at, is_home, group_count, has_media
    from analytics.user_records where p_user is null or user_id = p_user;
$function$;
revoke all on function public.admin_user_records(p_user uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_user_records(p_user uuid) to service_role;

CREATE OR REPLACE FUNCTION public.placement_together(p_pages uuid[])
 RETURNS TABLE(page_id uuid, group_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.page_id, p.group_id, m.user_id
    from public.page_placements p
    join public.pages s on s.id = p.page_id
    join public.group_members m on m.group_id = p.group_id and m.left_at is null
   where p.page_id = any (p_pages)
     and s.owner_id is not null
     and m.user_id <> s.owner_id
     and (s.owner_id = auth.uid() or (p.shared and public.is_current_member(p.group_id)))
     and (
       p.invite_all
       or exists (
         select 1 from public.joint_invitees i
          where i.page_id = p.page_id and i.group_id = p.group_id and i.user_id = m.user_id
       )
     );
$function$;
revoke all on function public.placement_together(p_pages uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.placement_together(p_pages uuid[]) to authenticated;
grant execute on function public.placement_together(p_pages uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.set_placement_together(p_page uuid, p_group uuid, p_users uuid[], p_everyone boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  picks uuid[] := coalesce(p_users, '{}'::uuid[]);
begin
  if not exists (select 1 from public.pages where id = p_page and owner_id = uid) then
    raise exception 'only its author sets who it is with' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.page_placements where page_id = p_page and group_id = p_group
  ) then
    raise exception 'it is not shared to that pool' using errcode = '42501';
  end if;
  perform public._require_member(p_group);
  if exists (
    select 1 from unnest(picks) u
     where u = uid
        or not exists (
          select 1 from public.group_members
           where group_id = p_group and user_id = u and left_at is null
        )
  ) then
    raise exception 'Only members of this Pool can be together here.' using errcode = '42501';
  end if;
  delete from public.joint_invitees
   where page_id = p_page and group_id = p_group and user_id <> all (picks);
  insert into public.joint_invitees (page_id, group_id, user_id)
  select p_page, p_group, u from unnest(picks) u
  on conflict do nothing;
  update public.page_placements
     set invite_all = coalesce(p_everyone, false)
   where page_id = p_page and group_id = p_group;
end;
$function$;
revoke all on function public.set_placement_together(p_page uuid, p_group uuid, p_users uuid[], p_everyone boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_placement_together(p_page uuid, p_group uuid, p_users uuid[], p_everyone boolean) to authenticated;
grant execute on function public.set_placement_together(p_page uuid, p_group uuid, p_users uuid[], p_everyone boolean) to service_role;

CREATE OR REPLACE FUNCTION public.my_thread_notes()
 RETURNS TABLE(note_id uuid, page_id uuid, owner_id uuid, title text, icon text, declared_start date, declared_end date, group_id uuid, group_name text, group_category_id uuid, group_category_name text, group_category_icon text, shared boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, s.id, s.owner_id, s.title, s.icon, s.declared_start, s.declared_end,
         p.group_id, po.name, p.group_category_id, l.name, l.icon, p.shared
    from public.notes r
    join public.pages s on s.id = r.page_id
    join public.page_placements p on p.page_id = r.page_id and p.group_id = r.thread_group_id
    left join public.groups po on po.id = p.group_id
    left join public.group_categories l on l.id = p.group_category_id
   where r.author_id = auth.uid()
     and r.thread_group_id is not null;
$function$;
revoke all on function public.my_thread_notes() from public, anon, authenticated, service_role;
grant execute on function public.my_thread_notes() to authenticated;
grant execute on function public.my_thread_notes() to service_role;

CREATE OR REPLACE FUNCTION public.set_group_on_home(p_group uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member(p_group);
begin
  update public.group_members
     set on_home = coalesce(p_on, true)
   where group_id = p_group and user_id = uid;
end;
$function$;
revoke all on function public.set_group_on_home(p_group uuid, p_on boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_group_on_home(p_group uuid, p_on boolean) to authenticated;
grant execute on function public.set_group_on_home(p_group uuid, p_on boolean) to service_role;

CREATE OR REPLACE FUNCTION public.my_left_group_notes()
 RETURNS TABLE(note_id uuid, group_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, s.group_id
    from public.notes r
    join public.pages s on s.id = r.page_id
   where r.author_id = auth.uid()
     and r.thread_group_id is null
     and s.owner_id is null
     and s.group_id is not null
     and not public.page_in_my_groups(s.id);
$function$;
revoke all on function public.my_left_group_notes() from public, anon, authenticated, service_role;
grant execute on function public.my_left_group_notes() to authenticated;
grant execute on function public.my_left_group_notes() to service_role;

CREATE OR REPLACE FUNCTION public.set_joint_together(p_page uuid, p_users uuid[], p_everyone boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid := public._joint_group(p_page);
  maker uuid;
  picks uuid[] := coalesce(p_users, '{}'::uuid[]);
begin
  if pid is null then
    raise exception 'only a joint record is together' using errcode = '42501';
  end if;
  perform public._require_member(pid);
  select created_by into maker from public.pages where id = p_page;
  if maker is distinct from uid then
    raise exception 'Only its maker can change who it is with.' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(picks) u
     where not exists (
       select 1 from public.group_members
        where group_id = pid and user_id = u and left_at is null
     )
  ) then
    raise exception 'Only members of this Pool can be together here.' using errcode = '42501';
  end if;

  delete from public.joint_invitees
   where page_id = p_page
     and group_id is null
     and user_id <> maker
     and user_id <> all (picks);
  insert into public.joint_invitees (page_id, user_id)
  select p_page, u from unnest(picks) u
  on conflict do nothing;

  -- hold_joint_invite_all keeps Everyone on against any other write; the
  -- maker's set is the one path that may turn it off (0022's reshape flag).
  perform set_config('weming.reshape', 'on', true);
  update public.pages
     set joint_invite_all = coalesce(p_everyone, false)
   where id = p_page;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;
revoke all on function public.set_joint_together(p_page uuid, p_users uuid[], p_everyone boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_joint_together(p_page uuid, p_users uuid[], p_everyone boolean) to authenticated;
grant execute on function public.set_joint_together(p_page uuid, p_users uuid[], p_everyone boolean) to service_role;

CREATE OR REPLACE FUNCTION public.remove_group_member(p_group uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_owner(p_group);
begin
  if p_user = uid then
    raise exception 'You can''t remove yourself.' using errcode = '22023';
  end if;
  if p_user is null or not exists (
    select 1 from public.group_members
     where group_id = p_group and user_id = p_user and left_at is null
  ) then
    raise exception 'They aren''t in this Pool.' using errcode = '22023';
  end if;
  perform public._leave_member(p_group, p_user, false);
  insert into public.group_removed_members (group_id, user_id, removed_by)
  values (p_group, p_user, uid)
  on conflict (group_id, user_id) do update
     set removed_by = excluded.removed_by, removed_at = now();
end;
$function$;
revoke all on function public.remove_group_member(p_group uuid, p_user uuid) from public, anon, authenticated, service_role;
grant execute on function public.remove_group_member(p_group uuid, p_user uuid) to authenticated;
grant execute on function public.remove_group_member(p_group uuid, p_user uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_board_layout(p_page uuid, p_group uuid, p_patch jsonb, p_clear text[] DEFAULT '{}'::text[], p_view text DEFAULT 'calendar'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  -- auth.uid() itself: _require_uid is the definer functions' alone (0011).
  uid uuid := auth.uid();
  start jsonb := '{}'::jsonb;
  cur jsonb;
  nxt jsonb;
  media text[];
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_view is null or p_view not in ('calendar', 'lane', 'members') then
    raise exception 'no such view' using errcode = '22023';
  end if;
  if p_group is null then
    select bl.layout into start
      from public.board_layouts bl
      join public.pages s on s.id = bl.page_id
     where bl.page_id = p_page
       and bl.scope = 'pool'
       and bl.view = p_view
       and s.owner_id is null
       and bl.group_id = s.group_id;
    insert into public.board_layouts (page_id, scope, user_id, layout, view)
    values (p_page, 'home', uid, coalesce(start, '{}'::jsonb), p_view)
    on conflict (page_id, user_id, view) where scope = 'home' do nothing;
    select layout into cur from public.board_layouts
     where page_id = p_page and scope = 'home' and user_id = uid and view = p_view
       for update;
  else
    insert into public.board_layouts (page_id, scope, group_id, layout, view)
    values (p_page, 'pool', p_group, '{}'::jsonb, p_view)
    on conflict (page_id, group_id, view) where scope = 'pool' do nothing;
    select layout into cur from public.board_layouts
     where page_id = p_page and scope = 'pool' and group_id = p_group and view = p_view
       for update;
  end if;

  if cur is null then
    raise exception 'that layout is not yours to set' using errcode = '42501';
  end if;

  select coalesce(array_agg(m), '{}'::text[]) into media
    from public.notes r, unnest(r.media) m
   where r.page_id = p_page;

  nxt := public._board_layout_prune(
    public._board_layout_clear(public._board_layout_merge(cur, p_patch), p_clear),
    media
  );

  if p_group is null then
    update public.board_layouts set layout = nxt
     where page_id = p_page and scope = 'home' and user_id = uid and view = p_view;
  else
    update public.board_layouts set layout = nxt
     where page_id = p_page and scope = 'pool' and group_id = p_group and view = p_view;
  end if;
  return nxt;
end;
$function$;
revoke all on function public.set_board_layout(p_page uuid, p_group uuid, p_patch jsonb, p_clear text[], p_view text) from public, anon, authenticated, service_role;
grant execute on function public.set_board_layout(p_page uuid, p_group uuid, p_patch jsonb, p_clear text[], p_view text) to authenticated;
grant execute on function public.set_board_layout(p_page uuid, p_group uuid, p_patch jsonb, p_clear text[], p_view text) to service_role;

CREATE OR REPLACE FUNCTION private.response_note_groups()
 RETURNS TABLE(note_id uuid, group_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, s.group_id
    from public.notes r
    join public.pages s on s.id = r.page_id
   where s.owner_id is null and s.group_id is not null
  union
  select r.id, p.group_id
    from public.notes r
    join public.page_placements p on p.page_id = r.page_id and p.shared
   where r.thread_group_id is null or p.group_id = r.thread_group_id;
$function$;
revoke all on function private.response_note_groups() from public, anon, authenticated, service_role;
grant execute on function private.response_note_groups() to authenticated;
grant execute on function private.response_note_groups() to anon;

CREATE OR REPLACE FUNCTION private.response_writers()
 RETURNS TABLE(note_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, r.author_id from public.notes r where r.author_id is not null
  union
  select rp.note_id, vm.user_id
    from private.response_note_groups() rp
    join private.visible_members() vm on vm.group_id = rp.group_id;
$function$;
revoke all on function private.response_writers() from public, anon, authenticated, service_role;
grant execute on function private.response_writers() to authenticated;
grant execute on function private.response_writers() to anon;

CREATE OR REPLACE FUNCTION private.group_page_pairs()
 RETURNS TABLE(page_id uuid, group_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id, s.group_id from public.pages s
   where s.owner_id is null and s.group_id in (select private.my_groups())
  union
  select p.page_id, p.group_id from public.page_placements p
   where p.shared and p.group_id in (select private.my_groups());
$function$;
revoke all on function private.group_page_pairs() from public, anon, authenticated, service_role;
grant execute on function private.group_page_pairs() to authenticated;
grant execute on function private.group_page_pairs() to anon;

CREATE OR REPLACE FUNCTION private.visible_placements()
 RETURNS TABLE(page_id uuid, group_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.page_id, p.group_id
    from public.page_placements p
    join public.pages s on s.id = p.page_id
   where p.shared
     and p.group_id in (select private.my_groups())
     and (p.group_id, s.owner_id) in (select * from private.visible_members());
$function$;
revoke all on function private.visible_placements() from public, anon, authenticated, service_role;
grant execute on function private.visible_placements() to authenticated;
grant execute on function private.visible_placements() to anon;

CREATE OR REPLACE FUNCTION public._notify_new_post(p_page uuid, p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.pages%rowtype;
  everyone boolean;
  invite_group uuid;
  actor uuid;
begin
  select * into s from public.pages where id = p_page;
  if s.id is null or p_group is null then
    return;
  end if;
  if s.owner_id is null then
    if s.group_id is distinct from p_group then
      return;
    end if;
    everyone := s.joint_invite_all;
    invite_group := null;
  else
    select p.invite_all into everyone
      from public.page_placements p
     where p.page_id = p_page and p.group_id = p_group and p.shared;
    if not found then
      return;
    end if;
    invite_group := p_group;
  end if;
  actor := coalesce(auth.uid(), s.owner_id, s.created_by);
  if actor is null then
    return;
  end if;

  insert into public.notifications as n
    (recipient_id, type, group_id, page_id, actor_id, invited)
  select m.user_id, 'new_post', p_group, p_page, actor, x.invited
    from public.group_members m
    cross join lateral (
      select everyone or exists (
        select 1 from public.joint_invitees i
         where i.page_id = p_page
           and i.user_id = m.user_id
           and i.group_id is not distinct from invite_group
      ) as invited
    ) x
   where m.group_id = p_group
     and m.left_at is null
     and m.user_id <> actor
     and m.user_id is distinct from s.owner_id
     and case public._notification_value(m.user_id, p_group, 'new_post')
           when 'all' then true
           when 'invited' then x.invited
           else false
         end
  on conflict (recipient_id, page_id) where type = 'new_post'
  do update set invited = true,
                group_id = excluded.group_id,
                actor_id = excluded.actor_id,
                created_at = now(),
                read_at = null,
                pushed_at = null
          where excluded.invited and not n.invited;
end;
$function$;
revoke all on function public._notify_new_post(p_page uuid, p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public._notify_new_post(p_page uuid, p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.my_notification_value(p_group uuid, p_type text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when auth.uid() is null then null
              else public._notification_value(auth.uid(), p_group, p_type) end;
$function$;
revoke all on function public.my_notification_value(p_group uuid, p_type text) from public, anon, authenticated, service_role;
grant execute on function public.my_notification_value(p_group uuid, p_type text) to authenticated;
grant execute on function public.my_notification_value(p_group uuid, p_type text) to service_role;

CREATE OR REPLACE FUNCTION private.visible_members()
 RETURNS TABLE(group_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.group_id, m.user_id from public.group_members m
   where m.left_at is null or m.keep_on_leave;
$function$;
revoke all on function private.visible_members() from public, anon, authenticated, service_role;
grant execute on function private.visible_members() to authenticated;
grant execute on function private.visible_members() to anon;

CREATE OR REPLACE FUNCTION public.add_reply(p_note uuid, p_body text, p_id uuid, p_group uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  if not public.can_respond(p_note) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  insert into public.note_replies (id, note_id, author_id, body, thread_group_id)
  values (coalesce(p_id, gen_random_uuid()), p_note, uid, btrim(coalesce(p_body, '')), p_group)
  returning id into rid;
  return rid;
end;
$function$;
revoke all on function public.add_reply(p_note uuid, p_body text, p_id uuid, p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public.add_reply(p_note uuid, p_body text, p_id uuid, p_group uuid) to authenticated;
grant execute on function public.add_reply(p_note uuid, p_body text, p_id uuid, p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.move_to_home(p_page uuid, p_my_category uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.pages
     where id = p_page and owner_id = uid and own_group_id is not null
  ) then
    raise exception 'only your record written in a pool moves to Home' using errcode = '42501';
  end if;
  if not exists (select 1 from public.my_categories where id = p_my_category and user_id = uid) then
    raise exception 'that lane is not yours' using errcode = '42501';
  end if;
  perform set_config('weming.reshape', 'on', true);
  update public.pages
     set own_group_id = null, declared_category_id = p_my_category
   where id = p_page;
  perform set_config('weming.reshape', 'off', true);
  delete from public.home_filing where user_id = uid and page_id = p_page;
end;
$function$;
revoke all on function public.move_to_home(p_page uuid, p_my_category uuid) from public, anon, authenticated, service_role;
grant execute on function public.move_to_home(p_page uuid, p_my_category uuid) to authenticated;
grant execute on function public.move_to_home(p_page uuid, p_my_category uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_group_theme(p_group uuid, p_theme text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member(p_group);
  if p_theme is not null and not public._theme_color_ok(p_theme) then
    raise exception 'no such colour' using errcode = '22023';
  end if;
  update public.groups set theme = p_theme where id = p_group;
end;
$function$;
revoke all on function public.set_group_theme(p_group uuid, p_theme text) from public, anon, authenticated, service_role;
grant execute on function public.set_group_theme(p_group uuid, p_theme text) to authenticated;
grant execute on function public.set_group_theme(p_group uuid, p_theme text) to service_role;

CREATE OR REPLACE FUNCTION public._hand_over_thread(p_page uuid, p_group uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.pages%rowtype;
  pl public.page_placements%rowtype;
  writers uuid[];
  opener uuid;
  jid uuid;
  part record;
begin
  select * into s from public.pages where id = p_page;
  select * into pl from public.page_placements where page_id = p_page and group_id = p_group;
  if s.id is null or s.owner_id is null or pl.page_id is null
     or not exists (select 1 from public.groups where id = p_group) then
    return null;
  end if;
  select array_agg(distinct author_id) into writers
    from public.notes
   where page_id = p_page and thread_group_id = p_group and author_id <> s.owner_id;
  if writers is null then
    return null;
  end if;
  -- Opened by whoever wrote there first: a joint record is credited to a
  -- member, and its owner, gone from it, is never one.
  select author_id into opener
    from public.notes
   where page_id = p_page and thread_group_id = p_group and author_id <> s.owner_id
   order by created_at, id
   limit 1;

  perform set_config('weming.reshape', 'on', true);

  insert into public.pages
    (owner_id, group_id, group_category_id, created_by, title, icon,
     declared_start, declared_end, joint_invite_all, created_at)
  values (
    null, p_group, pl.group_category_id, opener, s.title, s.icon,
    coalesce(s.declared_start, s.written_on), s.declared_end, pl.invite_all, s.created_at
  )
  returning id into jid;

  -- Its With there becomes the joint record's.
  insert into public.joint_invitees (page_id, user_id)
  select jid, i.user_id
    from public.joint_invitees i
   where i.page_id = p_page and i.group_id = p_group and i.user_id <> s.owner_id
  on conflict do nothing;
  delete from public.joint_invitees where page_id = p_page and group_id = p_group;

  -- The thread: their ripples become the joint record's, and their replies
  -- and reactions follow by ripple, already of this pool.
  update public.notes
     set page_id = jid, thread_group_id = null
   where page_id = p_page and thread_group_id = p_group;

  -- What members said in this pool on the owner's own ripples: kept on a
  -- placeholder in each such ripple's place, none for one nobody answered.
  -- The owner's own replies and reactions stay with their ripple.
  for part in
    select r.id
      from public.notes r
     where r.page_id = p_page
       and r.author_id = s.owner_id
       and r.parent_note_id is null
       and public._answered_by_others(r.id, p_group, s.owner_id)
  loop
    perform public._leave_placeholder(part.id, jid, p_group, s.owner_id);
  end loop;

  -- It looks the same in the pool, and on each writer's Home. A layout
  -- never changes splash (stamp_board_layout), so it is copied and the
  -- original goes.
  with moving as (
    delete from public.board_layouts b
     where b.page_id = p_page
       and (
         (b.scope = 'pool' and b.group_id = p_group)
         or (b.scope = 'home' and b.user_id = any (writers)
             and not exists (select 1 from public.notes r
                              where r.page_id = p_page and r.author_id = b.user_id))
       )
    returning b.*
  )
  insert into public.board_layouts (page_id, scope, group_id, user_id, view, layout)
  select jid, scope, group_id, user_id, view, layout from moving;
  update public.home_filing f
     set page_id = jid
   where f.page_id = p_page and f.user_id = any (writers)
     and not exists (select 1 from public.notes r
                      where r.page_id = p_page and r.author_id = f.user_id);

  -- Not a new post: what the pool was told about stays, pointing at it.
  delete from public.notifications where page_id = jid;
  delete from public.notifications
   where page_id = p_page and group_id = p_group and recipient_id = s.owner_id;
  update public.notifications
     set page_id = jid
   where page_id = p_page and group_id = p_group;

  update public.page_placements
     set shared = false, handed_to = jid, handed_at = now(), updated_at = now()
   where page_id = p_page and group_id = p_group;

  perform set_config('weming.reshape', 'off', true);
  return jid;
end;
$function$;
revoke all on function public._hand_over_thread(p_page uuid, p_group uuid) from public, anon, authenticated, service_role;
grant execute on function public._hand_over_thread(p_page uuid, p_group uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_group_theme(p_group uuid, p_theme text, p_mode text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member(p_group);
  if p_theme is not null and not public._theme_color_ok(p_theme) then
    raise exception 'no such colour' using errcode = '22023';
  end if;
  if p_mode is not null and p_mode not in ('dark', 'light', 'pastel') then
    raise exception 'no such mode' using errcode = '22023';
  end if;
  update public.groups
    set theme = p_theme,
        theme_mode = case when p_theme is null then null else p_mode end
    where id = p_group;
end;
$function$;
revoke all on function public.set_group_theme(p_group uuid, p_theme text, p_mode text) from public, anon, authenticated, service_role;
grant execute on function public.set_group_theme(p_group uuid, p_theme text, p_mode text) to authenticated;
grant execute on function public.set_group_theme(p_group uuid, p_theme text, p_mode text) to service_role;

CREATE OR REPLACE FUNCTION public.note_replies_in(p_notes uuid[])
 RETURNS TABLE(id uuid, note_id uuid, author_id uuid, body text, created_at timestamp with time zone, edited_at timestamp with time zone, hidden boolean, former boolean, thread_group_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id,
         r.note_id,
         r.author_id,
         case when r.hidden_at is null
                or r.author_id = auth.uid()
                or r.note_id in (select private.my_notes())
              then r.body end,
         r.created_at,
         r.edited_at,
         r.hidden_at is not null,
         -- responder_former: the ripple is in a pool, and the writer is a
         -- current member of none of its pools.
         exists (select 1 from public._note_groups(r.note_id))
           and not exists (
             select 1 from public._note_groups(r.note_id) p(group_id)
               join public.group_members m on m.group_id = p.group_id and m.user_id = r.author_id
              where m.left_at is null
           ),
         r.thread_group_id
    from public.note_replies r
   where r.note_id = any(p_notes)
     and case
       when r.thread_closed then
         auth.uid() is not null
         and (r.author_id = auth.uid() or r.note_id in (select private.notes_on_my_records()))
       else
         r.note_id in (select private.response_notes())
         and (
           r.author_id = auth.uid()
           or (r.note_id, r.author_id) in (select * from private.response_writers())
         )
         and (
           -- From no pool: to its writer, the record's owner, alone (H77) —
           -- read through the two lines below, never through a pool.
           r.author_id = auth.uid()
           or r.note_id in (select private.notes_on_my_records())
           or (r.thread_group_id in (select private.my_groups())
             and (r.thread_group_id, r.author_id) in (select * from private.visible_members())
             and (r.note_id, r.thread_group_id) in (select * from private.response_note_groups()))
         )
     end
   order by r.created_at, r.id;
$function$;
revoke all on function public.note_replies_in(p_notes uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.note_replies_in(p_notes uuid[]) to authenticated;
grant execute on function public.note_replies_in(p_notes uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.add_quoted_reply(p_note uuid, p_body text, p_id uuid, p_group uuid, p_quote text, p_quote_at integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
  words text;
begin
  if not public.can_respond(p_note) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  -- The words must be the note's: a quote is never put in someone's mouth.
  select body into words from public.notes where id = p_note;
  if p_quote is null or words is null or strpos(words, p_quote) = 0 then
    raise exception 'Those words are not in the note any more.' using errcode = '22023';
  end if;
  insert into public.note_replies (id, note_id, author_id, body, thread_group_id, quote, quote_at)
  values (
    coalesce(p_id, gen_random_uuid()),
    p_note,
    uid,
    btrim(coalesce(p_body, '')),
    p_group,
    p_quote,
    greatest(coalesce(p_quote_at, 0), 0)
  )
  returning id into rid;
  return rid;
end;
$function$;
revoke all on function public.add_quoted_reply(p_note uuid, p_body text, p_id uuid, p_group uuid, p_quote text, p_quote_at integer) from public, anon, authenticated, service_role;
grant execute on function public.add_quoted_reply(p_note uuid, p_body text, p_id uuid, p_group uuid, p_quote text, p_quote_at integer) to authenticated;
grant execute on function public.add_quoted_reply(p_note uuid, p_body text, p_id uuid, p_group uuid, p_quote text, p_quote_at integer) to service_role;

CREATE OR REPLACE FUNCTION public.note_reply_quotes_in(p_notes uuid[])
 RETURNS TABLE(id uuid, quote text, quote_at integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, r.quote, r.quote_at
    from public.note_replies_in(p_notes) i
    join public.note_replies r on r.id = i.id
   where r.quote is not null
     and i.body is not null;
$function$;
revoke all on function public.note_reply_quotes_in(p_notes uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.note_reply_quotes_in(p_notes uuid[]) to authenticated;
grant execute on function public.note_reply_quotes_in(p_notes uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.mark_seen(p_pages uuid[] DEFAULT '{}'::uuid[], p_groups uuid[] DEFAULT '{}'::uuid[], p_read boolean DEFAULT true)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  left_unread integer;
begin
  insert into public.page_seen (user_id, page_id, seen_at)
  select uid, s.id, now()
    from unnest(coalesce(p_pages, '{}')) as ids(id)
    join public.pages s on s.id = ids.id
  on conflict (user_id, page_id) do update set seen_at = greatest(public.page_seen.seen_at, excluded.seen_at);

  insert into public.group_seen (user_id, group_id, seen_at)
  select uid, m.group_id, now()
    from unnest(coalesce(p_groups, '{}')) as ids(id)
    join public.group_members m on m.group_id = ids.id and m.user_id = uid and m.left_at is null
  on conflict (user_id, group_id) do update set seen_at = greatest(public.group_seen.seen_at, excluded.seen_at);

  if coalesce(p_read, true) then
    update public.notifications
       set read_at = now()
     where recipient_id = uid
       and read_at is null
       and page_id = any (coalesce(p_pages, '{}'));
  end if;

  select count(*)::integer into left_unread
    from public.notifications
   where recipient_id = uid and read_at is null;
  return left_unread;
end;
$function$;
revoke all on function public.mark_seen(p_pages uuid[], p_groups uuid[], p_read boolean) from public, anon, authenticated, service_role;
grant execute on function public.mark_seen(p_pages uuid[], p_groups uuid[], p_read boolean) to authenticated;
grant execute on function public.mark_seen(p_pages uuid[], p_groups uuid[], p_read boolean) to service_role;


-- policies
create policy "notes are inserted by their author" on public."notes" as permissive for insert to public
  with check ((author_id = auth.uid()));
create policy "notes are updated by their author" on public."notes" as permissive for update to public
  using ((author_id = auth.uid()))
  with check ((author_id = auth.uid()));
create policy "notes are deleted by their author" on public."notes" as permissive for delete to public
  using ((author_id = auth.uid()));
create policy "audience rows belong to the note's author" on public."note_audience" as permissive for all to public
  using ((note_author(note_id) = auth.uid()))
  with check ((note_author(note_id) = auth.uid()));
create policy "group categories are added by current members" on public."group_categories" as permissive for insert to public
  with check (is_current_member(group_id));
create policy "category mappings belong to their owner" on public."category_mappings" as permissive for all to public
  using ((user_id = auth.uid()))
  with check ((user_id = auth.uid()));
create policy "note media is written by its owner" on storage."objects" as permissive for insert to authenticated
  with check (((bucket_id = 'ripple-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "group categories are edited by current members" on public."group_categories" as permissive for update to public
  using (is_current_member(group_id))
  with check (is_current_member(group_id));
create policy "note media is replaced by its owner" on storage."objects" as permissive for update to authenticated
  using (((bucket_id = 'ripple-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "note media is deleted by its owner" on storage."objects" as permissive for delete to authenticated
  using (((bucket_id = 'ripple-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "note media is listed by its owner" on storage."objects" as permissive for select to authenticated
  using (((bucket_id = 'ripple-media'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "pages belong to their owner" on public."pages" as permissive for all to public
  using ((owner_id = auth.uid()))
  with check ((owner_id = auth.uid()));
create policy "category mappings link my category into my group" on public."category_mappings" as restrictive for insert to public
  with check ((is_current_member(group_id) AND (EXISTS ( SELECT 1
   FROM my_categories c
  WHERE ((c.id = category_mappings.my_category_id) AND (c.user_id = auth.uid()))))));
create policy "category mappings stay my category in my group" on public."category_mappings" as restrictive for update to public
  with check ((is_current_member(group_id) AND (EXISTS ( SELECT 1
   FROM my_categories c
  WHERE ((c.id = category_mappings.my_category_id) AND (c.user_id = auth.uid()))))));
create policy "placements are made by the author in a group they are in" on public."page_placements" as permissive for insert to public
  with check (((page_owner(page_id) = auth.uid()) AND is_current_member(group_id) AND category_is_mine_in(group_category_id)));
create policy "placements are switched by the author in a group they are in" on public."page_placements" as permissive for update to public
  using ((page_owner(page_id) = auth.uid()))
  with check (((page_owner(page_id) = auth.uid()) AND is_current_member(group_id) AND category_is_mine_in(group_category_id)));
create policy "placements are removed by the author" on public."page_placements" as permissive for delete to public
  using ((page_owner(page_id) = auth.uid()));
create policy "joint pages are edited by current members" on public."pages" as permissive for update to public
  using (((owner_id IS NULL) AND is_current_member(group_id)))
  with check (((owner_id IS NULL) AND is_current_member(group_id)));
create policy "origins are removed by the page's owner" on public."page_origins" as permissive for delete to public
  using ((page_owner(page_id) = auth.uid()));
create policy "notes are readable by their author" on public."notes" as permissive for select to public
  using ((author_id = auth.uid()));
create policy "a group photo is written by the group's creator" on storage."objects" as permissive for insert to authenticated
  with check (((bucket_id = 'pool-photos'::text) AND is_group_creator(name)));
create policy "a group photo is replaced by the group's creator" on storage."objects" as permissive for update to authenticated
  using (((bucket_id = 'pool-photos'::text) AND is_group_creator(name)))
  with check (((bucket_id = 'pool-photos'::text) AND is_group_creator(name)));
create policy "a group photo is removed by the group's creator" on storage."objects" as permissive for delete to authenticated
  using (((bucket_id = 'pool-photos'::text) AND is_group_creator(name)));
create policy "a group photo is seen by the group's creator" on storage."objects" as permissive for select to authenticated
  using (((bucket_id = 'pool-photos'::text) AND is_group_creator(name)));
create policy "group layouts are written by current members" on public."board_layouts" as permissive for insert to public
  with check (((scope = 'pool'::text) AND is_current_member(group_id) AND page_in_group(page_id, group_id)));
create policy "group layouts are changed by current members" on public."board_layouts" as permissive for update to public
  using (((scope = 'pool'::text) AND is_current_member(group_id) AND page_in_group(page_id, group_id)))
  with check (((scope = 'pool'::text) AND is_current_member(group_id) AND page_in_group(page_id, group_id)));
create policy "group layouts are reset by current members" on public."board_layouts" as permissive for delete to public
  using (((scope = 'pool'::text) AND is_current_member(group_id) AND page_in_group(page_id, group_id)));
create policy "home layouts are written by their person" on public."board_layouts" as permissive for insert to public
  with check (((scope = 'home'::text) AND (user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM pages s
  WHERE (s.id = board_layouts.page_id)))));
create policy "reactions are left by a reader of an unlocked note" on public."note_reactions" as permissive for insert to public
  with check (((user_id = auth.uid()) AND can_respond(note_id)));
create policy "notes are written only into writable pages" on public."notes" as restrictive for insert to public
  with check (((page_id IS NULL) OR note_writable(page_id, thread_group_id)));
create policy "notes stay in writable pages" on public."notes" as restrictive for update to public
  with check (((page_id IS NULL) OR note_writable(page_id, thread_group_id)));
create policy "group defaults are set by the group's creator" on public."group_notification_defaults" as permissive for insert to public
  with check ((is_current_member(group_id) AND group_creator_is_me(group_id)));
create policy "group defaults are changed by the group's creator" on public."group_notification_defaults" as permissive for update to public
  using ((is_current_member(group_id) AND group_creator_is_me(group_id)))
  with check ((is_current_member(group_id) AND group_creator_is_me(group_id)));
create policy "group defaults are cleared by the group's creator" on public."group_notification_defaults" as permissive for delete to public
  using ((is_current_member(group_id) AND group_creator_is_me(group_id)));
create policy "my notification prefs are set in a group I am in" on public."member_notification_prefs" as permissive for insert to public
  with check (((user_id = auth.uid()) AND is_current_member(group_id)));
create policy "my notification prefs are changed in a group I am in" on public."member_notification_prefs" as permissive for update to public
  using ((user_id = auth.uid()))
  with check (((user_id = auth.uid()) AND is_current_member(group_id)));
create policy "my group settings are mine" on public."member_group_settings" as permissive for all to public
  using ((user_id = auth.uid()))
  with check (((user_id = auth.uid()) AND is_current_member(group_id)));
create policy "a group photo is written by a current member" on storage."objects" as permissive for insert to authenticated
  with check (((bucket_id = 'pool-photos'::text) AND is_group_member_object(name)));
create policy "a group photo is replaced by a current member" on storage."objects" as permissive for update to authenticated
  using (((bucket_id = 'pool-photos'::text) AND is_group_member_object(name)))
  with check (((bucket_id = 'pool-photos'::text) AND is_group_member_object(name)));
create policy "a group photo is removed by a current member" on storage."objects" as permissive for delete to authenticated
  using (((bucket_id = 'pool-photos'::text) AND is_group_member_object(name)));
create policy "a group photo is seen by a current member" on storage."objects" as permissive for select to authenticated
  using (((bucket_id = 'pool-photos'::text) AND is_group_member_object(name)));
create policy "filings are made into my categories" on public."home_filing" as permissive for insert to public
  with check (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM my_categories c
  WHERE ((c.id = home_filing.my_category_id) AND (c.user_id = auth.uid())))) AND (EXISTS ( SELECT 1
   FROM pages s
  WHERE (s.id = home_filing.page_id)))));
create policy "filings move among my categories" on public."home_filing" as permissive for update to public
  using ((user_id = auth.uid()))
  with check (((user_id = auth.uid()) AND (EXISTS ( SELECT 1
   FROM my_categories c
  WHERE ((c.id = home_filing.my_category_id) AND (c.user_id = auth.uid()))))));
create policy "removed members are allowed back by the group's owner" on public."group_removed_members" as permissive for delete to public
  using ((is_current_member(group_id) AND group_creator_is_me(group_id)));
create policy "group layouts are read by current members" on public."board_layouts" as permissive for select to public
  using (((scope = 'pool'::text) AND (group_id IN ( SELECT private.my_groups() AS my_groups)) AND ((page_id, group_id) IN ( SELECT group_page_pairs.page_id,
    group_page_pairs.group_id
   FROM private.group_page_pairs() group_page_pairs(page_id, group_id)))));
create policy "invitees are readable by the group's current members" on public."joint_invitees" as permissive for select to public
  using ((((group_id IS NOT NULL) AND (group_id IN ( SELECT private.my_groups() AS my_groups))) OR ((group_id IS NULL) AND (page_id IN ( SELECT private.my_groups_joint_pages() AS my_groups_joint_pages))) OR ((group_id IS NOT NULL) AND (page_id IN ( SELECT private.my_pages() AS my_pages)))));
create policy "placements are readable by the author and by members" on public."page_placements" as permissive for select to public
  using (((page_id IN ( SELECT private.my_pages() AS my_pages)) OR ((page_id, group_id) IN ( SELECT visible_placements.page_id,
    visible_placements.group_id
   FROM private.visible_placements() visible_placements(page_id, group_id)))));
create policy "invites are readable by current members" on public."group_invites" as permissive for select to public
  using ((group_id IN ( SELECT private.my_groups() AS my_groups)));
create policy "group categories are readable by current members" on public."group_categories" as permissive for select to public
  using ((group_id IN ( SELECT private.my_groups() AS my_groups)));
create policy "group members are readable by current members" on public."group_members" as permissive for select to public
  using ((group_id IN ( SELECT private.my_groups() AS my_groups)));
create policy "group defaults are read by current members" on public."group_notification_defaults" as permissive for select to public
  using ((group_id IN ( SELECT private.my_groups() AS my_groups)));
create policy "removed members are read by the group's owner" on public."group_removed_members" as permissive for select to public
  using (((group_id IN ( SELECT private.my_groups() AS my_groups)) AND (group_id IN ( SELECT private.my_owned_groups() AS my_owned_groups))));
create policy "groups are readable by current members" on public."groups" as permissive for select to public
  using ((id IN ( SELECT private.my_groups() AS my_groups)));
create policy "profiles are readable by group companions" on public."profiles" as permissive for select to public
  using ((id IN ( SELECT private.companions() AS companions)));
create policy "reactions are readable with their note" on public."note_reactions" as permissive for select to public
  using (
CASE
    WHEN thread_closed THEN ((auth.uid() IS NOT NULL) AND ((user_id = auth.uid()) OR (note_id IN ( SELECT private.notes_on_my_records() AS notes_on_my_records))))
    ELSE ((note_id IN ( SELECT private.response_notes() AS response_notes)) AND ((user_id = auth.uid()) OR ((note_id, user_id) IN ( SELECT response_writers.note_id,
        response_writers.user_id
       FROM private.response_writers() response_writers(note_id, user_id)))) AND ((thread_group_id IS NULL) OR (user_id = auth.uid()) OR (note_id IN ( SELECT private.notes_on_my_records() AS notes_on_my_records)) OR ((thread_group_id IN ( SELECT private.my_groups() AS my_groups)) AND ((thread_group_id, user_id) IN ( SELECT visible_members.group_id,
        visible_members.user_id
       FROM private.visible_members() visible_members(group_id, user_id))) AND ((note_id, thread_group_id) IN ( SELECT response_note_groups.note_id,
        response_note_groups.group_id
       FROM private.response_note_groups() response_note_groups(note_id, group_id))))))
END);
create policy "views are readable by the note's author" on public."note_views" as permissive for select to public
  using ((note_id IN ( SELECT private.my_notes() AS my_notes)));
create policy "notes are readable through my groups" on public."notes" as permissive for select to public
  using ((id IN ( SELECT private.group_notes() AS group_notes)));
create policy "origins are readable by the page's owner" on public."page_origins" as permissive for select to public
  using ((page_id IN ( SELECT private.my_pages() AS my_pages)));
create policy "pages are readable through my groups" on public."pages" as permissive for select to public
  using ((id IN ( SELECT private.group_pages() AS group_pages)));
create policy "page seen marks are their owner's" on public."page_seen" as permissive for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "group seen marks are their owner's" on public."group_seen" as permissive for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));

-- analytics views
create view analytics.locked_notes as
 SELECT a.note_id
   FROM note_audience a
  WHERE (a.target_type = 'lock'::audience_target)
UNION
 SELECT r.id AS note_id
   FROM (notes r
     JOIN note_audience a ON (((a.note_id = r.parent_note_id) AND (a.target_type = 'lock'::audience_target))));
create view analytics.page_groups as
 SELECT s.id AS page_id,
    s.group_id,
    s.created_at AS at
   FROM pages s
  WHERE ((s.owner_id IS NULL) AND (s.group_id IS NOT NULL))
UNION ALL
 SELECT p.page_id,
    p.group_id,
    GREATEST(s.created_at, p.created_at) AS at
   FROM (page_placements p
     JOIN pages s ON ((s.id = p.page_id)))
  WHERE p.shared;
create view analytics.note_groups as
 SELECT r.id AS note_id,
    COALESCE(r.thread_group_id, sp.group_id) AS group_id,
        CASE
            WHEN (r.thread_group_id IS NULL) THEN sp.at
            ELSE NULL::timestamp with time zone
        END AS entered_at
   FROM (notes r
     LEFT JOIN analytics.page_groups sp ON (((sp.page_id = r.page_id) AND (r.thread_group_id IS NULL))))
  WHERE (((r.thread_group_id IS NOT NULL) OR (sp.group_id IS NOT NULL)) AND (NOT (r.id IN ( SELECT locked_notes.note_id
           FROM analytics.locked_notes))));
create view analytics.group_events as
 SELECT sp.group_id,
    COALESCE(s.created_by, s.owner_id) AS user_id,
    'splash'::text AS kind,
    sp.at,
    s.id AS page_id,
    (EXISTS ( SELECT 1
           FROM notes r
          WHERE ((r.page_id = s.id) AND (r.author_id = COALESCE(s.created_by, s.owner_id)) AND (cardinality(r.media) > 0)))) AS has_media,
    (s.id)::text AS item_key
   FROM (analytics.page_groups sp
     JOIN pages s ON ((s.id = sp.page_id)))
  WHERE (COALESCE(s.created_by, s.owner_id) IS NOT NULL)
UNION ALL
 SELECT rp.group_id,
    r.author_id AS user_id,
    'ripple'::text AS kind,
    r.created_at AS at,
    r.page_id,
    (cardinality(r.media) > 0) AS has_media,
    (r.id)::text AS item_key
   FROM (analytics.note_groups rp
     JOIN notes r ON ((r.id = rp.note_id)))
  WHERE ((r.author_id IS NOT NULL) AND ((rp.entered_at IS NULL) OR (r.created_at >= rp.entered_at)))
UNION ALL
 SELECT COALESCE(x.thread_group_id, rp.group_id) AS group_id,
    x.author_id AS user_id,
    'reply'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (x.id)::text AS item_key
   FROM ((note_replies x
     JOIN notes r ON ((r.id = x.note_id)))
     LEFT JOIN analytics.note_groups rp ON (((rp.note_id = x.note_id) AND (x.thread_group_id IS NULL))))
  WHERE ((x.thread_group_id IS NOT NULL) OR ((rp.group_id IS NOT NULL) AND ((rp.entered_at IS NULL) OR (x.created_at >= rp.entered_at))))
UNION ALL
 SELECT COALESCE(x.thread_group_id, rp.group_id) AS group_id,
    x.user_id,
    'reaction'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (((((x.note_id)::text || ':'::text) || (x.user_id)::text) || ':'::text) || (x.created_at)::text) AS item_key
   FROM ((note_reactions x
     JOIN notes r ON ((r.id = x.note_id)))
     LEFT JOIN analytics.note_groups rp ON (((rp.note_id = x.note_id) AND (x.thread_group_id IS NULL))))
  WHERE ((x.thread_group_id IS NOT NULL) OR ((rp.group_id IS NOT NULL) AND ((rp.entered_at IS NULL) OR (x.created_at >= rp.entered_at))));
create view analytics.group_people as
 WITH people AS (
         SELECT group_members.group_id,
            group_members.user_id
           FROM group_members
        UNION
         SELECT invite_opens.group_id,
            invite_opens.user_id
           FROM invite_opens
        )
 SELECT p.group_id,
    p.user_id,
    pr.display_name,
    LEAST(io.opened_at, m.joined_at) AS invited_at,
    m.joined_at,
    m.left_at,
    COALESCE((pl.owner_id = p.user_id), false) AS is_owner
   FROM ((((people p
     JOIN groups pl ON ((pl.id = p.group_id)))
     JOIN profiles pr ON ((pr.id = p.user_id)))
     LEFT JOIN group_members m ON (((m.group_id = p.group_id) AND (m.user_id = p.user_id))))
     LEFT JOIN invite_opens io ON (((io.group_id = p.group_id) AND (io.user_id = p.user_id))));
create view analytics.notification_outcomes as
 SELECT n.id AS notification_id,
    n.recipient_id AS user_id,
    n.group_id,
    n.type,
    n.delivered_at,
    n.clicked_at,
    inf.started_at AS influenced_open_at
   FROM (notifications n
     LEFT JOIN LATERAL ( SELECT o.started_at
           FROM app_opens o
          WHERE ((n.clicked_at IS NULL) AND (o.user_id = n.recipient_id) AND (o.source = 'direct'::text) AND (o.started_at > n.delivered_at) AND (o.started_at <= (n.delivered_at + '00:30:00'::interval)))
          ORDER BY o.started_at
         LIMIT 1) inf ON (true))
  WHERE (n.delivered_at IS NOT NULL);
create view analytics.app_open_kinds as
 SELECT o.id,
    o.user_id,
    o.started_at,
    o.platform,
        CASE
            WHEN (o.source = 'notification'::text) THEN 'notification'::text
            WHEN (EXISTS ( SELECT 1
               FROM notifications n_1
              WHERE ((n_1.recipient_id = o.user_id) AND (n_1.delivered_at IS NOT NULL) AND (n_1.clicked_at IS NULL) AND (o.started_at > n_1.delivered_at) AND (o.started_at <= (n_1.delivered_at + '00:30:00'::interval))))) THEN 'influenced'::text
            ELSE 'direct'::text
        END AS kind,
    n.group_id AS notification_group_id
   FROM (app_opens o
     LEFT JOIN notifications n ON ((n.id = o.notification_id)));
create view analytics.invite_link_visits as
 SELECT i.group_id,
    v.opened_at
   FROM (invite_link_opens v
     JOIN group_invites i ON ((i.id = v.invite_id)));
create view analytics.home_pages as
 SELECT id AS page_id,
    owner_id AS user_id,
    created_at,
    is_welcome
   FROM pages s
  WHERE ((owner_id IS NOT NULL) AND (own_group_id IS NULL));
create view analytics.user_events as
 SELECT h.user_id,
    NULL::uuid AS group_id,
    'splash'::text AS kind,
    h.created_at AS at,
    h.page_id,
    (EXISTS ( SELECT 1
           FROM notes r
          WHERE ((r.page_id = h.page_id) AND (r.author_id = h.user_id) AND (cardinality(r.media) > 0) AND (NOT r.is_welcome)))) AS has_media,
    (h.page_id)::text AS item_key
   FROM analytics.home_pages h
  WHERE (NOT h.is_welcome)
UNION ALL
 SELECT r.author_id AS user_id,
    NULL::uuid AS group_id,
    'ripple'::text AS kind,
    r.created_at AS at,
    r.page_id,
    (cardinality(r.media) > 0) AS has_media,
    (r.id)::text AS item_key
   FROM notes r
  WHERE ((r.author_id IS NOT NULL) AND (NOT r.is_welcome) AND (r.thread_group_id IS NULL) AND ((r.page_id IS NULL) OR (r.page_id IN ( SELECT home_pages.page_id
           FROM analytics.home_pages))))
UNION ALL
 SELECT x.author_id AS user_id,
    NULL::uuid AS group_id,
    'reply'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (x.id)::text AS item_key
   FROM (note_replies x
     JOIN notes r ON ((r.id = x.note_id)))
  WHERE ((x.thread_group_id IS NULL) AND (r.thread_group_id IS NULL) AND ((r.page_id IS NULL) OR (r.page_id IN ( SELECT home_pages.page_id
           FROM analytics.home_pages))))
UNION ALL
 SELECT x.user_id,
    NULL::uuid AS group_id,
    'reaction'::text AS kind,
    x.created_at AS at,
    r.page_id,
    false AS has_media,
    (((((x.note_id)::text || ':'::text) || (x.user_id)::text) || ':'::text) || (x.created_at)::text) AS item_key
   FROM (note_reactions x
     JOIN notes r ON ((r.id = x.note_id)))
  WHERE ((x.thread_group_id IS NULL) AND (r.thread_group_id IS NULL) AND ((r.page_id IS NULL) OR (r.page_id IN ( SELECT home_pages.page_id
           FROM analytics.home_pages))))
UNION ALL
 SELECT e.user_id,
    e.group_id,
    e.kind,
    e.at,
    e.page_id,
    e.has_media,
    e.item_key
   FROM analytics.group_events e;
create view analytics.user_records as
 SELECT COALESCE(created_by, owner_id) AS user_id,
    id AS page_id,
    created_at,
    ((owner_id IS NOT NULL) AND (own_group_id IS NULL)) AS is_home,
    (( SELECT count(DISTINCT sp.group_id) AS count
           FROM analytics.page_groups sp
          WHERE (sp.page_id = s.id)))::integer AS group_count,
    (EXISTS ( SELECT 1
           FROM notes r
          WHERE ((r.page_id = s.id) AND (r.author_id = COALESCE(s.created_by, s.owner_id)) AND (cardinality(r.media) > 0) AND (NOT r.is_welcome)))) AS has_media
   FROM pages s
  WHERE ((COALESCE(created_by, owner_id) IS NOT NULL) AND (NOT is_welcome));
create view analytics.push_status as
 SELECT user_id,
    (count(*))::integer AS subscriptions,
    max(last_used_at) AS last_used_at
   FROM push_subscriptions ps
  GROUP BY user_id;
create view analytics.open_permissions as
 SELECT DISTINCT ON (user_id) user_id,
    notification_permission AS permission,
    started_at AS at
   FROM app_opens o
  WHERE (notification_permission IS NOT NULL)
  ORDER BY user_id, started_at DESC;

-- ============================================================
-- Compatibility for the app still running (CLAUDE.md, Data is real 5):
-- old type names as domains, old tables as views with their old
-- columns, and renamed functions under their old names. Dropped by the
-- contract migration once the renamed app is deployed.
-- ============================================================
create domain public.ripple_mode as public.note_mode;
create domain public.splash_type as public.page_type;
create domain public.pool_kind as public.group_kind;
create domain public.pool_visibility as public.group_visibility;
create view public.pools with (security_invoker = on) as
  select id, name, invite_code, owner_id, ephemeral, born_from_page as born_from_splash, created_at, kind, visibility, photo_path, photo_version, invite_all_by_default, theme, theme_mode
  from public.groups;
grant insert, select, update, delete on public.pools to anon;
grant insert, select, update, delete on public.pools to authenticated;
grant insert, select, update, delete on public.pools to service_role;
create view public.ripple_audience with (security_invoker = on) as
  select note_id as ripple_id, target_type, list_id, group_id as pool_id
  from public.note_audience;
grant insert, select, update, delete on public.ripple_audience to anon;
grant insert, select, update, delete on public.ripple_audience to authenticated;
grant insert, select, update, delete on public.ripple_audience to service_role;
create view public.ripple_views with (security_invoker = on) as
  select note_id as ripple_id, viewer_id, viewed_at
  from public.note_views;
grant insert, select, update, delete on public.ripple_views to anon;
grant insert, select, update, delete on public.ripple_views to authenticated;
grant insert, select, update, delete on public.ripple_views to service_role;
create view public.ripples with (security_invoker = on) as
  select id, author_id, body as note, media, occurred_on, occurred_time, ended_at, planned, participants, created_at, parent_note_id as parent_ripple_id, started_at, page_id as splash_id, written_on, thread_group_id as thread_pool_id, video_previews, media_meta, is_welcome
  from public.notes;
grant insert, select, update, delete on public.ripples to anon;
grant insert, select, update, delete on public.ripples to authenticated;
grant insert, select, update, delete on public.ripples to service_role;
create view public.pool_lanes with (security_invoker = on) as
  select id, group_id as pool_id, name, icon, position, description
  from public.group_categories;
grant insert, select, delete on public.pool_lanes to anon;
grant insert, select, delete on public.pool_lanes to authenticated;
grant insert, select, update, delete on public.pool_lanes to service_role;
create view public.pool_members with (security_invoker = on) as
  select group_id as pool_id, user_id, joined_at, left_at, include_history, keep_on_leave, on_home
  from public.group_members;
grant insert, select, update, delete on public.pool_members to anon;
grant insert, select, update, delete on public.pool_members to authenticated;
grant insert, select, update, delete on public.pool_members to service_role;
create view public.pool_invites with (security_invoker = on) as
  select id, group_id as pool_id, token, created_by, created_at, expires_at, revoked_at
  from public.group_invites;
grant insert, select, update, delete on public.pool_invites to anon;
grant insert, select, update, delete on public.pool_invites to authenticated;
grant insert, select, update, delete on public.pool_invites to service_role;
create view public.splash_placements with (security_invoker = on) as
  select page_id as splash_id, group_id as pool_id, group_category_id as pool_lane_id, shared, created_at, updated_at, origin_group_name as origin_pool_name, origin_group_category_name as origin_pool_lane_name, origin_group_category_icon as origin_pool_lane_icon, invite_all, handed_to, handed_at
  from public.page_placements;
grant insert, select, delete on public.splash_placements to anon;
grant insert, select, delete on public.splash_placements to authenticated;
grant insert, select, update, delete on public.splash_placements to service_role;
create view public.splash_origins with (security_invoker = on) as
  select id, page_id as splash_id, group_name as pool_name, group_category_name as pool_lane_name, group_category_icon as pool_lane_icon, recorded_at
  from public.page_origins;
grant insert, select, update, delete on public.splash_origins to anon;
grant insert, select, update, delete on public.splash_origins to authenticated;
grant insert, select, update, delete on public.splash_origins to service_role;
create view public.lane_mappings with (security_invoker = on) as
  select id, user_id, my_category_id, group_category_id as pool_lane_id, created_at, group_id as pool_id, is_default, share_by_default, is_home
  from public.category_mappings;
grant insert, select, update, delete on public.lane_mappings to anon;
grant insert, select, update, delete on public.lane_mappings to authenticated;
grant insert, select, update, delete on public.lane_mappings to service_role;
create view public.splashes with (security_invoker = on) as
  select id, group_id as pool_id, type, prompt, ends_at, owner_id, created_at, title, declared_start, declared_end, session_id, pinned_at, declared_category_id as declared_lane_id, icon, group_category_id as pool_lane_id, created_by, written_on, own_group_id as own_pool_id, joint_invite_all, description, is_welcome
  from public.pages;
grant insert, select, update, delete on public.splashes to anon;
grant insert, select, update, delete on public.splashes to authenticated;
grant insert, select, update, delete on public.splashes to service_role;
create view public.ripple_reactions with (security_invoker = on) as
  select note_id as ripple_id, user_id, emoji, created_at, thread_group_id as thread_pool_id, thread_closed
  from public.note_reactions;
grant insert, select, delete on public.ripple_reactions to authenticated;
grant insert, select, update, delete on public.ripple_reactions to service_role;
create view public.ripple_replies with (security_invoker = on) as
  select id, note_id as ripple_id, author_id, body, created_at, edited_at, hidden_at, hidden_by, thread_group_id as thread_pool_id, thread_closed, quote, quote_at
  from public.note_replies;
grant insert, select, update, delete on public.ripple_replies to service_role;
create view public.pool_notification_defaults with (security_invoker = on) as
  select group_id as pool_id, type, value
  from public.group_notification_defaults;
grant insert, select, update, delete on public.pool_notification_defaults to anon;
grant insert, select, update, delete on public.pool_notification_defaults to authenticated;
grant insert, select, update, delete on public.pool_notification_defaults to service_role;
create view public.member_pool_settings with (security_invoker = on) as
  select group_id as pool_id, user_id, theme, theme_mode
  from public.member_group_settings;
grant insert, select, update, delete on public.member_pool_settings to authenticated;
grant insert, select, update, delete on public.member_pool_settings to service_role;
create view public.pool_removed_members with (security_invoker = on) as
  select group_id as pool_id, user_id, removed_by, removed_at
  from public.group_removed_members;
grant insert, select, update, delete on public.pool_removed_members to authenticated;
grant insert, select, update, delete on public.pool_removed_members to service_role;
create view public.splash_seen with (security_invoker = on) as
  select user_id, page_id as splash_id, seen_at
  from public.page_seen;
grant select on public.splash_seen to authenticated;
grant insert, select, update, delete on public.splash_seen to service_role;
create view public.pool_seen with (security_invoker = on) as
  select user_id, group_id as pool_id, seen_at
  from public.group_seen;
grant select on public.pool_seen to authenticated;
grant insert, select, update, delete on public.pool_seen to service_role;
create view private.sessions_0079 with (security_invoker = on) as
  select id, owner_id, kind, title, month, declared_start, declared_end, category_id as lane_id, created_at
  from public.sessions;
grant insert, select, update, delete on private.sessions_0079 to anon;
grant insert, select, update, delete on private.sessions_0079 to authenticated;
grant insert, select, update, delete on private.sessions_0079 to service_role;
create view private.profiles_0079 with (security_invoker = on) as
  select id, display_name, avatar_url, timezone, last_active_at, created_at, avatar_path, avatar_version, theme_color, theme_mode, welcome_page_created as welcome_splash_created
  from public.profiles;
grant insert, select, update, delete on private.profiles_0079 to anon;
grant insert, select, update, delete on private.profiles_0079 to authenticated;
grant insert, select, update, delete on private.profiles_0079 to service_role;
create view private.joint_invitees_0079 with (security_invoker = on) as
  select page_id as splash_id, user_id, invited_at, group_id as pool_id, id
  from public.joint_invitees;
grant select on private.joint_invitees_0079 to authenticated;
grant insert, select, update, delete on private.joint_invitees_0079 to service_role;
create view private.board_layouts_0079 with (security_invoker = on) as
  select id, page_id as splash_id, scope, group_id as pool_id, user_id, layout, updated_at, updated_by, view
  from public.board_layouts;
grant insert, select, update, delete on private.board_layouts_0079 to anon;
grant insert, select, update, delete on private.board_layouts_0079 to authenticated;
grant insert, select, update, delete on private.board_layouts_0079 to service_role;
create view private.member_notification_prefs_0079 with (security_invoker = on) as
  select group_id as pool_id, user_id, type, value
  from public.member_notification_prefs;
grant insert, select, update, delete on private.member_notification_prefs_0079 to anon;
grant insert, select, update, delete on private.member_notification_prefs_0079 to authenticated;
grant insert, select, update, delete on private.member_notification_prefs_0079 to service_role;
create view private.notifications_0079 with (security_invoker = on) as
  select id, recipient_id, type, group_id as pool_id, page_id as splash_id, note_id as ripple_id, reply_id, actor_id, invited, count, created_at, read_at, pushed_at, delivered_at, clicked_at
  from public.notifications;
grant insert, select, update, delete on private.notifications_0079 to anon;
grant insert, select, update, delete on private.notifications_0079 to authenticated;
grant insert, select, update, delete on private.notifications_0079 to service_role;
create view private.home_filing_0079 with (security_invoker = on) as
  select user_id, page_id as splash_id, my_category_id as my_lane_id, created_at
  from public.home_filing;
grant insert, select, delete on private.home_filing_0079 to anon;
grant insert, select, delete on private.home_filing_0079 to authenticated;
grant insert, select, update, delete on private.home_filing_0079 to service_role;
create view private.invite_opens_0079 with (security_invoker = on) as
  select group_id as pool_id, user_id, opened_at
  from public.invite_opens;
grant insert, select, update, delete on private.invite_opens_0079 to service_role;
CREATE OR REPLACE FUNCTION public._require_member_0079(pid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.pool_members
     where pool_id = pid and user_id = uid and left_at is null
  ) then
    raise exception 'not a member of this pool' using errcode = '42501';
  end if;
  return uid;
end;
$function$;
revoke all on function public._require_member_0079(pid uuid) from public, anon, authenticated, service_role;
grant execute on function public._require_member_0079(pid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._require_only_mine_0079(sid uuid, uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from public.ripples where splash_id = sid and author_id <> uid) then
    raise exception 'others have written here' using errcode = '42501';
  end if;
end;
$function$;
revoke all on function public._require_only_mine_0079(sid uuid, uid uuid) from public, anon, authenticated, service_role;
grant execute on function public._require_only_mine_0079(sid uuid, uid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._place_on_0079(sid uuid, uid uuid, cid uuid, plid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid;
begin
  -- `cid` is no longer read: a record is placed per record (0033).
  select pool_id into pid from public.pool_lanes where id = plid;
  if pid is null then
    raise exception 'no such pool lane' using errcode = '42501';
  end if;
  perform public._require_member_0079(pid);
  insert into public.splash_placements (splash_id, pool_id, pool_lane_id, shared)
  values (sid, pid, plid, true)
  on conflict (splash_id, pool_id)
  do update set pool_lane_id = excluded.pool_lane_id, shared = true, updated_at = now();
end;
$function$;
revoke all on function public._place_on_0079(sid uuid, uid uuid, cid uuid, plid uuid) from public, anon, authenticated, service_role;
grant execute on function public._place_on_0079(sid uuid, uid uuid, cid uuid, plid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._set_links_0079(pid uuid, uid uuid, p_links jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  link jsonb;
  plid uuid;
  cid uuid;
  mid uuid;
  wants_default boolean;
begin
  if p_links is not null and jsonb_typeof(p_links) <> 'array' then
    raise exception 'links must be an array' using errcode = '22023';
  end if;

  -- Gone: every link not in the set ("Don't connect" is a null lane).
  delete from public.lane_mappings m
   where m.pool_id = pid and m.user_id = uid
     and not exists (
       select 1 from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) e
        where (e ->> 'pool_lane_id')::uuid = m.pool_lane_id
          and nullif(e ->> 'my_category_id', '')::uuid = m.my_category_id
     );

  -- Markers cleared, then set row by row: the partial unique indexes check
  -- each row as it is written.
  update public.lane_mappings
     set is_default = false, share_by_default = null, is_home = false
   where pool_id = pid and user_id = uid
     and (is_default or is_home);

  for link in select * from jsonb_array_elements(coalesce(p_links, '[]'::jsonb)) loop
    plid := (link ->> 'pool_lane_id')::uuid;
    cid := nullif(link ->> 'my_category_id', '')::uuid;
    if cid is null then
      continue;
    end if;
    if not exists (select 1 from public.pool_lanes where id = plid and pool_id = pid) then
      raise exception 'pool lane % is not in this pool', plid using errcode = '42501';
    end if;
    if not exists (select 1 from public.my_categories where id = cid and user_id = uid) then
      raise exception 'lane % is not yours', cid using errcode = '42501';
    end if;

    insert into public.lane_mappings (user_id, my_category_id, pool_lane_id, pool_id)
    values (uid, cid, plid, pid)
    on conflict (my_category_id, pool_lane_id) do update set pool_id = excluded.pool_id
    returning id into mid;

    wants_default := coalesce((link ->> 'is_default')::boolean, false);
    update public.lane_mappings
       set is_home = coalesce((link ->> 'is_home')::boolean, false),
           is_default = wants_default,
           share_by_default = case when wants_default
                                   then coalesce((link ->> 'share_by_default')::boolean, false)
                              end
     where id = mid;
  end loop;
  -- A (my lane, pool) left with no default gets its oldest link, at commit.
end;
$function$;
revoke all on function public._set_links_0079(pid uuid, uid uuid, p_links jsonb) from public, anon, authenticated, service_role;
grant execute on function public._set_links_0079(pid uuid, uid uuid, p_links jsonb) to service_role;

CREATE OR REPLACE FUNCTION public._require_owner_0079(pid uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member_0079(pid);
begin
  perform 1 from public.pools where id = pid and owner_id = uid for update;
  if not found then
    raise exception 'Only the Pool''s owner can do that.' using errcode = '42501';
  end if;
  return uid;
end;
$function$;
revoke all on function public._require_owner_0079(pid uuid) from public, anon, authenticated, service_role;
grant execute on function public._require_owner_0079(pid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._detach_thread_0079(sid uuid, pid uuid, made jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  rec record;
  pl record;
  pool_name text;
  writer uuid;
  cid uuid;
  nid uuid;
begin
  select title, icon, declared_start, declared_end into rec from public.splashes where id = sid;
  select sp.pool_lane_id, l.name, l.icon into pl
    from public.splash_placements sp
    join public.pool_lanes l on l.id = sp.pool_lane_id
   where sp.splash_id = sid and sp.pool_id = pid;
  select name into pool_name from public.pools where id = pid;
  for writer in
    select distinct author_id from public.ripples where splash_id = sid and thread_pool_id = pid
  loop
    cid := coalesce(
      (made ->> (writer || ':' || pl.pool_lane_id))::uuid,
      (select f.my_lane_id from private.home_filing_0079 f
        where f.user_id = writer and f.splash_id = sid),
      (select m.my_category_id from public.lane_mappings m
        where m.user_id = writer and m.pool_lane_id = pl.pool_lane_id and m.is_home),
      (select c.id from public.my_categories c
        where c.user_id = writer and lower(c.name) = lower(pl.name)
        order by c.position limit 1)
    );
    if cid is null then
      insert into public.my_categories (user_id, name, icon, position)
      values (
        writer,
        pl.name,
        pl.icon,
        coalesce((select max(position) + 1 from public.my_categories where user_id = writer), 0)
      )
      returning id into cid;
    end if;
    insert into public.splashes
      (owner_id, title, icon, declared_start, declared_end, declared_lane_id, created_at)
    values (
      writer,
      rec.title,
      rec.icon,
      rec.declared_start,
      rec.declared_end,
      cid,
      (select min(created_at) from public.ripples
        where splash_id = sid and thread_pool_id = pid and author_id = writer)
    )
    returning id into nid;
    update public.ripples
       set splash_id = nid, thread_pool_id = null
     where splash_id = sid and thread_pool_id = pid and author_id = writer;
    insert into public.splash_origins (splash_id, pool_name, pool_lane_name, pool_lane_icon)
    values (nid, coalesce(pool_name, 'A pool'), pl.name, pl.icon);
  end loop;
end;
$function$;
revoke all on function public._detach_thread_0079(sid uuid, pid uuid, made jsonb) from public, anon, authenticated, service_role;
grant execute on function public._detach_thread_0079(sid uuid, pid uuid, made jsonb) to service_role;

CREATE OR REPLACE FUNCTION public._notification_value_0079(uid uuid, pid uuid, p_type text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when coalesce((select s.paused from public.notification_settings s where s.user_id = uid), false)
      then 'off'
    else coalesce(
      (select m.value from private.member_notification_prefs_0079 m
        where m.pool_id = pid and m.user_id = uid and m.type = p_type),
      (select d.value from public.pool_notification_defaults d
        where d.pool_id = pid and d.type = p_type),
      case p_type when 'new_post' then 'invited' when 'reply' then 'on' else 'off' end
    )
  end;
$function$;
revoke all on function public._notification_value_0079(uid uuid, pid uuid, p_type text) from public, anon, authenticated, service_role;
grant execute on function public._notification_value_0079(uid uuid, pid uuid, p_type text) to service_role;

CREATE OR REPLACE FUNCTION private.response_writers_0079()
 RETURNS TABLE(ripple_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, r.author_id from public.ripples r where r.author_id is not null
  union
  select rp.ripple_id, vm.user_id
    from private.response_ripple_pools() rp
    join private.visible_members_0079() vm on vm.pool_id = rp.pool_id;
$function$;
revoke all on function private.response_writers_0079() from public, anon, authenticated, service_role;
grant execute on function private.response_writers_0079() to authenticated;
grant execute on function private.response_writers_0079() to anon;

CREATE OR REPLACE FUNCTION private.companions_0079()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select theirs.user_id from public.pool_members theirs
   where theirs.pool_id in (select private.my_pools());
$function$;
revoke all on function private.companions_0079() from public, anon, authenticated, service_role;
grant execute on function private.companions_0079() to authenticated;
grant execute on function private.companions_0079() to anon;

CREATE OR REPLACE FUNCTION private.visible_placements_0079()
 RETURNS TABLE(splash_id uuid, pool_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.splash_id, p.pool_id
    from public.splash_placements p
    join public.splashes s on s.id = p.splash_id
   where p.shared
     and p.pool_id in (select private.my_pools())
     and (p.pool_id, s.owner_id) in (select * from private.visible_members_0079());
$function$;
revoke all on function private.visible_placements_0079() from public, anon, authenticated, service_role;
grant execute on function private.visible_placements_0079() to authenticated;
grant execute on function private.visible_placements_0079() to anon;

CREATE OR REPLACE FUNCTION public._notify_new_post_0079(p_splash uuid, p_pool uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.splashes%rowtype;
  everyone boolean;
  invite_pool uuid;
  actor uuid;
begin
  select * into s from public.splashes where id = p_splash;
  if s.id is null or p_pool is null then
    return;
  end if;
  if s.owner_id is null then
    if s.pool_id is distinct from p_pool then
      return;
    end if;
    everyone := s.joint_invite_all;
    invite_pool := null;
  else
    select p.invite_all into everyone
      from public.splash_placements p
     where p.splash_id = p_splash and p.pool_id = p_pool and p.shared;
    if not found then
      return;
    end if;
    invite_pool := p_pool;
  end if;
  actor := coalesce(auth.uid(), s.owner_id, s.created_by);
  if actor is null then
    return;
  end if;

  insert into private.notifications_0079 as n
    (recipient_id, type, pool_id, splash_id, actor_id, invited)
  select m.user_id, 'new_post', p_pool, p_splash, actor, x.invited
    from public.pool_members m
    cross join lateral (
      select everyone or exists (
        select 1 from private.joint_invitees_0079 i
         where i.splash_id = p_splash
           and i.user_id = m.user_id
           and i.pool_id is not distinct from invite_pool
      ) as invited
    ) x
   where m.pool_id = p_pool
     and m.left_at is null
     and m.user_id <> actor
     and m.user_id is distinct from s.owner_id
     and case public._notification_value_0079(m.user_id, p_pool, 'new_post')
           when 'all' then true
           when 'invited' then x.invited
           else false
         end
  on conflict (recipient_id, splash_id) where type = 'new_post'
  do update set invited = true,
                pool_id = excluded.pool_id,
                actor_id = excluded.actor_id,
                created_at = now(),
                read_at = null,
                pushed_at = null
          where excluded.invited and not n.invited;
end;
$function$;
revoke all on function public._notify_new_post_0079(p_splash uuid, p_pool uuid) from public, anon, authenticated, service_role;
grant execute on function public._notify_new_post_0079(p_splash uuid, p_pool uuid) to service_role;

CREATE OR REPLACE FUNCTION public._response_thread_0079(rid uuid, uid uuid, wanted uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.ripples%rowtype;
  s public.splashes%rowtype;
  pid uuid;
begin
  select * into r from public.ripples where id = rid;
  if r.id is null or r.splash_id is null then
    return null;
  end if;
  if r.thread_pool_id is not null then
    return r.thread_pool_id;
  end if;
  select * into s from public.splashes where id = r.splash_id;
  if s.owner_id is null then
    return s.pool_id;
  end if;
  if wanted is not null then
    if not exists (
      select 1 from public.splash_placements p
       where p.splash_id = s.id and p.pool_id = wanted and p.shared
    ) or not exists (
      select 1 from public.pool_members m
       where m.pool_id = wanted and m.user_id = uid and m.left_at is null
    ) then
      raise exception 'You can''t respond here from that Pool.' using errcode = '42501';
    end if;
    return wanted;
  end if;
  if uid = s.owner_id then
    return null;
  end if;
  -- The first pool the writer joined where the record is shared; a current
  -- membership before a kept former one.
  select p.pool_id into pid
    from public.splash_placements p
    join public.pool_members m on m.pool_id = p.pool_id and m.user_id = uid
   where p.splash_id = s.id and p.shared
   order by (m.left_at is null) desc, m.joined_at, p.pool_id
   limit 1;
  return pid;
end;
$function$;
revoke all on function public._response_thread_0079(rid uuid, uid uuid, wanted uuid) from public, anon, authenticated, service_role;
grant execute on function public._response_thread_0079(rid uuid, uid uuid, wanted uuid) to service_role;

CREATE OR REPLACE FUNCTION private.visible_members_0079()
 RETURNS TABLE(pool_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.pool_id, m.user_id from public.pool_members m
   where m.left_at is null or m.keep_on_leave;
$function$;
revoke all on function private.visible_members_0079() from public, anon, authenticated, service_role;
grant execute on function private.visible_members_0079() to authenticated;
grant execute on function private.visible_members_0079() to anon;

CREATE OR REPLACE FUNCTION public._leave_member_0079(pid uuid, uid uuid, keep boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sid uuid;
begin
  if keep is null then
    raise exception 'keep or remove must be chosen' using errcode = '22023';
  end if;
  if not keep then
    for sid in
      select distinct r.splash_id
        from public.ripples r
        join public.splashes s on s.id = r.splash_id
       where r.thread_pool_id = pid and s.owner_id = uid
    loop
      perform public._hand_over_thread_0079(sid, pid);
    end loop;
  end if;
  update public.pool_members
     set left_at = now(), keep_on_leave = keep
   where pool_id = pid and user_id = uid;
end;
$function$;
revoke all on function public._leave_member_0079(pid uuid, uid uuid, keep boolean) from public, anon, authenticated, service_role;
grant execute on function public._leave_member_0079(pid uuid, uid uuid, keep boolean) to service_role;

CREATE OR REPLACE FUNCTION public._leave_placeholder_0079(rid uuid, target uuid, pid uuid, owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  holder uuid;
begin
  select occurred_on, created_at, written_on into r from public.ripples where id = rid;
  perform set_config('weming.inherit_backfill', 'on', true);
  insert into public.ripples (author_id, splash_id, note, media, occurred_on, created_at, written_on)
  values (null, target, null, '{}', r.occurred_on, r.created_at, r.written_on)
  returning id into holder;
  perform set_config('weming.inherit_backfill', 'off', true);
  update public.ripple_replies
     set ripple_id = holder
   where ripple_id = rid and (pid is null or thread_pool_id = pid) and author_id <> owner;
  update public.ripple_reactions
     set ripple_id = holder
   where ripple_id = rid and (pid is null or thread_pool_id = pid) and user_id <> owner;
  update private.notifications_0079
     set ripple_id = holder
   where ripple_id = rid and (pid is null or pool_id = pid) and recipient_id <> owner;
end;
$function$;
revoke all on function public._leave_placeholder_0079(rid uuid, target uuid, pid uuid, owner uuid) from public, anon, authenticated, service_role;
grant execute on function public._leave_placeholder_0079(rid uuid, target uuid, pid uuid, owner uuid) to service_role;

CREATE OR REPLACE FUNCTION public._answered_by_others_0079(rid uuid, pid uuid, owner uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from public.ripple_replies x
                  where x.ripple_id = rid and (pid is null or x.thread_pool_id = pid)
                    and x.author_id <> owner)
      or exists (select 1 from public.ripple_reactions x
                  where x.ripple_id = rid and (pid is null or x.thread_pool_id = pid)
                    and x.user_id <> owner);
$function$;
revoke all on function public._answered_by_others_0079(rid uuid, pid uuid, owner uuid) from public, anon, authenticated, service_role;
grant execute on function public._answered_by_others_0079(rid uuid, pid uuid, owner uuid) to service_role;

CREATE OR REPLACE FUNCTION public._hand_over_thread_0079(p_splash uuid, p_pool uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.splashes%rowtype;
  pl public.splash_placements%rowtype;
  writers uuid[];
  opener uuid;
  jid uuid;
  part record;
begin
  select * into s from public.splashes where id = p_splash;
  select * into pl from public.splash_placements where splash_id = p_splash and pool_id = p_pool;
  if s.id is null or s.owner_id is null or pl.splash_id is null
     or not exists (select 1 from public.pools where id = p_pool) then
    return null;
  end if;
  select array_agg(distinct author_id) into writers
    from public.ripples
   where splash_id = p_splash and thread_pool_id = p_pool and author_id <> s.owner_id;
  if writers is null then
    return null;
  end if;
  -- Opened by whoever wrote there first: a joint record is credited to a
  -- member, and its owner, gone from it, is never one.
  select author_id into opener
    from public.ripples
   where splash_id = p_splash and thread_pool_id = p_pool and author_id <> s.owner_id
   order by created_at, id
   limit 1;

  perform set_config('weming.reshape', 'on', true);

  insert into public.splashes
    (owner_id, pool_id, pool_lane_id, created_by, title, icon,
     declared_start, declared_end, joint_invite_all, created_at)
  values (
    null, p_pool, pl.pool_lane_id, opener, s.title, s.icon,
    coalesce(s.declared_start, s.written_on), s.declared_end, pl.invite_all, s.created_at
  )
  returning id into jid;

  -- Its With there becomes the joint record's.
  insert into private.joint_invitees_0079 (splash_id, user_id)
  select jid, i.user_id
    from private.joint_invitees_0079 i
   where i.splash_id = p_splash and i.pool_id = p_pool and i.user_id <> s.owner_id
  on conflict do nothing;
  delete from private.joint_invitees_0079 where splash_id = p_splash and pool_id = p_pool;

  -- The thread: their ripples become the joint record's, and their replies
  -- and reactions follow by ripple, already of this pool.
  update public.ripples
     set splash_id = jid, thread_pool_id = null
   where splash_id = p_splash and thread_pool_id = p_pool;

  -- What members said in this pool on the owner's own ripples: kept on a
  -- placeholder in each such ripple's place, none for one nobody answered.
  -- The owner's own replies and reactions stay with their ripple.
  for part in
    select r.id
      from public.ripples r
     where r.splash_id = p_splash
       and r.author_id = s.owner_id
       and r.parent_ripple_id is null
       and public._answered_by_others_0079(r.id, p_pool, s.owner_id)
  loop
    perform public._leave_placeholder_0079(part.id, jid, p_pool, s.owner_id);
  end loop;

  -- It looks the same in the pool, and on each writer's Home. A layout
  -- never changes splash (stamp_board_layout), so it is copied and the
  -- original goes.
  with moving as (
    delete from private.board_layouts_0079 b
     where b.splash_id = p_splash
       and (
         (b.scope = 'pool' and b.pool_id = p_pool)
         or (b.scope = 'home' and b.user_id = any (writers)
             and not exists (select 1 from public.ripples r
                              where r.splash_id = p_splash and r.author_id = b.user_id))
       )
    returning b.*
  )
  insert into private.board_layouts_0079 (splash_id, scope, pool_id, user_id, view, layout)
  select jid, scope, pool_id, user_id, view, layout from moving;
  update private.home_filing_0079 f
     set splash_id = jid
   where f.splash_id = p_splash and f.user_id = any (writers)
     and not exists (select 1 from public.ripples r
                      where r.splash_id = p_splash and r.author_id = f.user_id);

  -- Not a new post: what the pool was told about stays, pointing at it.
  delete from private.notifications_0079 where splash_id = jid;
  delete from private.notifications_0079
   where splash_id = p_splash and pool_id = p_pool and recipient_id = s.owner_id;
  update private.notifications_0079
     set splash_id = jid
   where splash_id = p_splash and pool_id = p_pool;

  update public.splash_placements
     set shared = false, handed_to = jid, handed_at = now(), updated_at = now()
   where splash_id = p_splash and pool_id = p_pool;

  perform set_config('weming.reshape', 'off', true);
  return jid;
end;
$function$;
revoke all on function public._hand_over_thread_0079(p_splash uuid, p_pool uuid) from public, anon, authenticated, service_role;
grant execute on function public._hand_over_thread_0079(p_splash uuid, p_pool uuid) to service_role;

CREATE OR REPLACE FUNCTION public._leave_thread_placeholder_0079(rid uuid, owner uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  holder uuid;
begin
  select splash_id, thread_pool_id, occurred_on, created_at, written_on into r
    from public.ripples where id = rid;
  perform set_config('weming.inherit_backfill', 'on', true);
  insert into public.ripples
    (author_id, splash_id, thread_pool_id, note, media, occurred_on, created_at, written_on)
  values (null, r.splash_id, r.thread_pool_id, null, '{}', r.occurred_on, r.created_at, r.written_on)
  returning id into holder;
  perform set_config('weming.inherit_backfill', 'off', true);
  update public.ripple_replies set ripple_id = holder
   where ripple_id = rid and author_id <> owner;
  update public.ripple_reactions set ripple_id = holder
   where ripple_id = rid and user_id <> owner;
  update private.notifications_0079 set ripple_id = holder
   where ripple_id = rid and recipient_id <> owner;
end;
$function$;
revoke all on function public._leave_thread_placeholder_0079(rid uuid, owner uuid) from public, anon, authenticated, service_role;
grant execute on function public._leave_thread_placeholder_0079(rid uuid, owner uuid) to service_role;

CREATE OR REPLACE FUNCTION public.admin_pools()
 RETURNS TABLE(pool_id uuid, name text, created_at timestamp with time zone, owner_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select p.id, p.name, p.created_at, p.owner_id from public.pools p; $function$;
revoke all on function public.admin_pools() from public, anon, authenticated, service_role;
grant execute on function public.admin_pools() to service_role;

CREATE OR REPLACE FUNCTION public.admin_pool_people(p_pool uuid DEFAULT NULL::uuid)
 RETURNS TABLE(pool_id uuid, user_id uuid, display_name text, invited_at timestamp with time zone, joined_at timestamp with time zone, left_at timestamp with time zone, is_owner boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select pool_id, user_id, display_name, invited_at, joined_at, left_at, is_owner
        from analytics.pool_people where p_pool is null or pool_id = p_pool; $function$;
revoke all on function public.admin_pool_people(p_pool uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_pool_people(p_pool uuid) to service_role;

CREATE OR REPLACE FUNCTION public.admin_pool_events(p_pool uuid DEFAULT NULL::uuid)
 RETURNS TABLE(pool_id uuid, user_id uuid, kind text, at timestamp with time zone, splash_id uuid, has_media boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select pool_id, user_id, kind, at, splash_id, has_media from analytics.pool_events where p_pool is null or pool_id = p_pool; $function$;
revoke all on function public.admin_pool_events(p_pool uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_pool_events(p_pool uuid) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_author(rid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select author_id from public.ripples where id = rid;
$function$;
revoke all on function public.ripple_author(rid uuid) from public, anon, authenticated, service_role;
grant execute on function public.ripple_author(rid uuid) to public;
grant execute on function public.ripple_author(rid uuid) to anon;
grant execute on function public.ripple_author(rid uuid) to authenticated;
grant execute on function public.ripple_author(rid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.record_ripple_view(rid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.can_see_ripple(rid) then
    raise exception 'ripple not visible' using errcode = '42501';
  end if;

  -- Authors do not witness themselves, so opening one's own Ripple is a
  -- no-op rather than an error: it happens constantly (A6).
  if public.ripple_author(rid) = auth.uid() then
    return;
  end if;

  -- Re-opening refreshes viewed_at; the count is people, not openings.
  insert into public.ripple_views (ripple_id, viewer_id, viewed_at)
  values (rid, auth.uid(), now())
  on conflict (ripple_id, viewer_id) do update set viewed_at = now();
end;
$function$;
revoke all on function public.record_ripple_view(rid uuid) from public, anon, authenticated, service_role;
grant execute on function public.record_ripple_view(rid uuid) to public;
grant execute on function public.record_ripple_view(rid uuid) to authenticated;
grant execute on function public.record_ripple_view(rid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.can_see_ripple(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.ripples r
     where r.id = rid
       and (
         r.author_id = auth.uid()
         or public.ripple_in_my_pools(r.id)
       )
  );
$function$;
revoke all on function public.can_see_ripple(rid uuid) from public, anon, authenticated, service_role;
grant execute on function public.can_see_ripple(rid uuid) to public;
grant execute on function public.can_see_ripple(rid uuid) to anon;
grant execute on function public.can_see_ripple(rid uuid) to authenticated;
grant execute on function public.can_see_ripple(rid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_span(started timestamp with time zone, ended timestamp with time zone)
 RETURNS tstzrange
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when started is null then null
    -- A running timer holds the axis until it is stopped, which is what makes
    -- "at most one in-progress timer" fall out of the same constraint.
    when ended is null then tstzrange(started, 'infinity', '[)')
    -- Half-open, so back-to-back records touching at an endpoint do not
    -- overlap: 09:00-10:00 and 10:00-11:00 are adjacent, not concurrent.
    when ended > started then tstzrange(started, ended, '[)')
    -- A drop is a point, and a point inside a span *is* inside it. An empty
    -- range would overlap nothing and let drops land on top of a session.
    else tstzrange(started, started, '[]')
  end
$function$;
revoke all on function public.ripple_span(started timestamp with time zone, ended timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.ripple_span(started timestamp with time zone, ended timestamp with time zone) to public;
grant execute on function public.ripple_span(started timestamp with time zone, ended timestamp with time zone) to anon;
grant execute on function public.ripple_span(started timestamp with time zone, ended timestamp with time zone) to authenticated;
grant execute on function public.ripple_span(started timestamp with time zone, ended timestamp with time zone) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_is_locked(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.ripple_audience a
     where a.target_type = 'lock'
       and a.ripple_id in (
         select rid
         union all
         select parent_ripple_id from public.ripples where id = rid
       )
  );
$function$;
revoke all on function public.ripple_is_locked(rid uuid) from public, anon, authenticated, service_role;
grant execute on function public.ripple_is_locked(rid uuid) to public;
grant execute on function public.ripple_is_locked(rid uuid) to anon;
grant execute on function public.ripple_is_locked(rid uuid) to authenticated;
grant execute on function public.ripple_is_locked(rid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.shares_pool(other uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.pool_members mine
      join public.pool_members theirs on theirs.pool_id = mine.pool_id
     where mine.user_id = auth.uid()
       and mine.left_at is null
       and theirs.user_id = other
  );
$function$;
revoke all on function public.shares_pool(other uuid) from public, anon, authenticated, service_role;
grant execute on function public.shares_pool(other uuid) to public;
grant execute on function public.shares_pool(other uuid) to authenticated;
grant execute on function public.shares_pool(other uuid) to service_role;

CREATE OR REPLACE FUNCTION public.splash_owner(sid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select owner_id from public.splashes where id = sid;
$function$;
revoke all on function public.splash_owner(sid uuid) from public, anon, authenticated, service_role;
grant execute on function public.splash_owner(sid uuid) to public;
grant execute on function public.splash_owner(sid uuid) to authenticated;
grant execute on function public.splash_owner(sid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.splash_in_my_pools(sid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.splashes s
     where s.id = sid
       and (
         (s.owner_id is null and public.is_current_member(s.pool_id))
         or exists (
           select 1
             from public.splash_placements p
            where p.splash_id = s.id
              and p.shared
              and public.is_current_member(p.pool_id)
              and public.member_visible(p.pool_id, s.owner_id)
         )
       )
  );
$function$;
revoke all on function public.splash_in_my_pools(sid uuid) from public, anon, authenticated, service_role;
grant execute on function public.splash_in_my_pools(sid uuid) to public;
grant execute on function public.splash_in_my_pools(sid uuid) to authenticated;
grant execute on function public.splash_in_my_pools(sid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.splash_writable(sid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.splashes s
     where s.id = sid
       and (
         s.owner_id = auth.uid()
         or (s.owner_id is null and public.is_current_member(s.pool_id))
       )
  );
$function$;
revoke all on function public.splash_writable(sid uuid) from public, anon, authenticated, service_role;
grant execute on function public.splash_writable(sid uuid) to public;
grant execute on function public.splash_writable(sid uuid) to authenticated;
grant execute on function public.splash_writable(sid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_in_my_pools(rid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.ripples r
      join public.splashes s on s.id = r.splash_id
     where r.id = rid
       and not public.ripple_is_locked(r.id)
       and (
         (s.owner_id is null
           and public.is_current_member(s.pool_id)
           -- A placeholder (0061) has no author: the pool reads it.
           and (r.author_id is null or public.member_visible(s.pool_id, r.author_id)))
         or (s.owner_id = r.author_id and public.splash_in_my_pools(s.id))
         -- A member's ripple on someone's record (0035): followed by
         -- keep_on_leave; read by the record's owner, on or off, and by
         -- the pool's current members while the record is shared there.
         -- A placeholder there (0065) has no author: the thread reads it.
         or (r.thread_pool_id is not null
           and s.owner_id is not null
           and (r.author_id is null or public.member_visible(r.thread_pool_id, r.author_id))
           and (
             s.owner_id = auth.uid()
             or (public.is_current_member(r.thread_pool_id)
               and public.member_visible(r.thread_pool_id, s.owner_id)
               and exists (
                 select 1 from public.splash_placements p
                  where p.splash_id = s.id and p.pool_id = r.thread_pool_id and p.shared
               ))
           ))
         -- A thread handed over when I left its pool with remove (0061):
         -- mine to read on my record as it stood then, nothing written after.
         or (s.owner_id is null
           and r.author_id is not null
           and exists (
             select 1 from public.splash_placements p
               join public.splashes o on o.id = p.splash_id
              where p.handed_to = s.id
                and o.owner_id = auth.uid()
                and r.created_at <= p.handed_at
           ))
       )
  );
$function$;
revoke all on function public.ripple_in_my_pools(rid uuid) from public, anon, authenticated, service_role;
grant execute on function public.ripple_in_my_pools(rid uuid) to public;
grant execute on function public.ripple_in_my_pools(rid uuid) to authenticated;
grant execute on function public.ripple_in_my_pools(rid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.lane_is_mine_in(plid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.pool_lanes l
     where l.id = plid
       and public.is_current_member(l.pool_id)
  );
$function$;
revoke all on function public.lane_is_mine_in(plid uuid) from public, anon, authenticated, service_role;
grant execute on function public.lane_is_mine_in(plid uuid) to public;
grant execute on function public.lane_is_mine_in(plid uuid) to authenticated;
grant execute on function public.lane_is_mine_in(plid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._invite_pool(p_token text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select i.pool_id
    from public.pool_invites i
   where i.token = p_token
     and i.revoked_at is null
     and i.expires_at > now();
$function$;
revoke all on function public._invite_pool(p_token text) from public, anon, authenticated, service_role;
grant execute on function public._invite_pool(p_token text) to service_role;

CREATE OR REPLACE FUNCTION public._splash_lane(sid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select declared_lane_id from public.splashes where id = sid;
$function$;
revoke all on function public._splash_lane(sid uuid) from public, anon, authenticated, service_role;
grant execute on function public._splash_lane(sid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_lane_links(p_pool uuid, p_links jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member_0079(p_pool);
begin
  perform public._set_links_0079(p_pool, uid, p_links);
end;
$function$;
revoke all on function public.set_lane_links(p_pool uuid, p_links jsonb) from public, anon, authenticated, service_role;
grant execute on function public.set_lane_links(p_pool uuid, p_links jsonb) to authenticated;
grant execute on function public.set_lane_links(p_pool uuid, p_links jsonb) to service_role;

CREATE OR REPLACE FUNCTION public.create_invite(p_pool uuid, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS TABLE(token text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member_0079(p_pool);
begin
  return query
  insert into public.pool_invites (pool_id, token, created_by)
  values (
    p_pool,
    -- 24 bytes is 32 base64 characters, no padding; made URL-safe.
    translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'),
    uid
  )
  returning pool_invites.token, pool_invites.expires_at;
end;
$function$;
revoke all on function public.create_invite(p_pool uuid, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.create_invite(p_pool uuid, _compat_0079 boolean) to authenticated;
grant execute on function public.create_invite(p_pool uuid, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.leave_pool(p_pool uuid, p_keep boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member_0079(p_pool);
begin
  if exists (select 1 from public.pools where id = p_pool and owner_id = uid) then
    raise exception 'The owner can''t leave. Make someone else the owner first.'
      using errcode = '42501';
  end if;
  perform public._leave_member_0079(p_pool, uid, p_keep);
end;
$function$;
revoke all on function public.leave_pool(p_pool uuid, p_keep boolean) from public, anon, authenticated, service_role;
grant execute on function public.leave_pool(p_pool uuid, p_keep boolean) to authenticated;
grant execute on function public.leave_pool(p_pool uuid, p_keep boolean) to service_role;

CREATE OR REPLACE FUNCTION public.delete_joint_splash(p_splash uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  others integer;
begin
  select pool_id into pid
    from public.splashes
   where id = p_splash and owner_id is null
   for update;
  if pid is null then
    raise exception 'no such joint splash' using errcode = 'P0002';
  end if;
  perform public._require_member_0079(pid);

  select count(*) into others
    from public.ripples
   where splash_id = p_splash and author_id is distinct from uid;
  if others > 0 then
    raise exception 'This splash holds % ripple% by other members.', others,
      case when others = 1 then '' else 's' end
      using errcode = '42501';
  end if;

  delete from public.splashes where id = p_splash;
end;
$function$;
revoke all on function public.delete_joint_splash(p_splash uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_joint_splash(p_splash uuid) to authenticated;
grant execute on function public.delete_joint_splash(p_splash uuid) to service_role;

CREATE OR REPLACE FUNCTION public.create_own_pool_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text DEFAULT NULL::text, p_declared_start date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member_0079(p_pool);
  sid uuid;
begin
  if not exists (select 1 from public.pool_lanes where id = p_pool_lane and pool_id = p_pool) then
    raise exception 'pool lane is not in this pool' using errcode = '42501';
  end if;

  insert into public.splashes (id, owner_id, own_pool_id, title, icon, declared_start)
  values (
    coalesce(p_id, gen_random_uuid()),
    uid,
    p_pool,
    coalesce(btrim(p_title), ''),
    nullif(btrim(coalesce(p_icon, '')), ''),
    p_declared_start
  )
  returning id into sid;

  insert into public.splash_placements (splash_id, pool_id, pool_lane_id, shared)
  values (sid, p_pool, p_pool_lane, true);
  return sid;
end;
$function$;
revoke all on function public.create_own_pool_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date) from public, anon, authenticated, service_role;
grant execute on function public.create_own_pool_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date) to authenticated;
grant execute on function public.create_own_pool_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date) to service_role;

CREATE OR REPLACE FUNCTION public.rename_pool(p_pool uuid, p_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member_0079(p_pool);
  update public.pools set name = btrim(p_name) where id = p_pool;
end;
$function$;
revoke all on function public.rename_pool(p_pool uuid, p_name text) from public, anon, authenticated, service_role;
grant execute on function public.rename_pool(p_pool uuid, p_name text) to authenticated;
grant execute on function public.rename_pool(p_pool uuid, p_name text) to service_role;

CREATE OR REPLACE FUNCTION public.create_pool(p_name text, p_kind pool_kind, p_lanes jsonb, p_include_history boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid;
  lane jsonb;
  ord bigint;
  plid uuid;
  links jsonb := '[]'::jsonb;
begin
  if p_lanes is null or jsonb_typeof(p_lanes) <> 'array'
     or jsonb_array_length(p_lanes) not between 1 and 12 then
    raise exception 'a pool needs between 1 and 12 lanes' using errcode = '22023';
  end if;

  insert into public.pools (name, kind, visibility, owner_id)
  values (btrim(p_name), p_kind, 'private', uid)
  returning id into pid;

  insert into public.pool_members (pool_id, user_id, include_history)
  values (pid, uid, coalesce(p_include_history, false));

  for lane, ord in select * from jsonb_array_elements(p_lanes) with ordinality loop
    insert into public.pool_lanes (pool_id, name, icon, description, position)
    values (
      pid,
      btrim(lane ->> 'name'),
      nullif(btrim(coalesce(lane ->> 'icon', '')), ''),
      nullif(btrim(coalesce(lane ->> 'description', '')), ''),
      ord - 1
    )
    returning id into plid;
    links := links || jsonb_build_array(jsonb_build_object(
      'pool_lane_id', plid,
      'my_category_id', lane ->> 'my_category_id',
      'direction', lane ->> 'direction'
    ));
  end loop;

  -- Links made here are advanced links like any other (0033); nothing
  -- earlier is placed.
  perform public._set_links_0079(pid, uid, links);

  return pid;
end;
$function$;
revoke all on function public.create_pool(p_name text, p_kind pool_kind, p_lanes jsonb, p_include_history boolean) from public, anon, authenticated, service_role;
grant execute on function public.create_pool(p_name text, p_kind pool_kind, p_lanes jsonb, p_include_history boolean) to authenticated;
grant execute on function public.create_pool(p_name text, p_kind pool_kind, p_lanes jsonb, p_include_history boolean) to service_role;

CREATE OR REPLACE FUNCTION public.delete_pool(p_pool uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  owned_by uuid;
begin
  select owner_id into owned_by from public.pools where id = p_pool for update;
  if not found then
    raise exception 'no such pool' using errcode = 'P0002';
  end if;
  if owned_by is null or owned_by <> uid then
    raise exception 'Only the Pool''s owner can delete it.' using errcode = '42501';
  end if;
  perform public._require_member_0079(p_pool);
  if exists (
    select 1 from public.pool_members
     where pool_id = p_pool and user_id <> uid and left_at is null
  ) then
    raise exception 'Remove everyone else or transfer ownership first.' using errcode = '42501';
  end if;
  perform public._teardown_pool(p_pool);
end;
$function$;
revoke all on function public.delete_pool(p_pool uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_pool(p_pool uuid) to authenticated;
grant execute on function public.delete_pool(p_pool uuid) to service_role;

CREATE OR REPLACE FUNCTION public.is_pool_creator(object_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
      from public.pools p
      join public.pool_members m on m.pool_id = p.id
     where p.id::text = object_name
       and p.owner_id = auth.uid()
       and m.user_id = auth.uid()
       and m.left_at is null
  );
$function$;
revoke all on function public.is_pool_creator(object_name text) from public, anon, authenticated, service_role;
grant execute on function public.is_pool_creator(object_name text) to authenticated;
grant execute on function public.is_pool_creator(object_name text) to service_role;

CREATE OR REPLACE FUNCTION public.splash_to_mine(p_splash uuid, p_my_lane uuid, p_place_on uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, pool_id, pool_lane_id, own_pool_id into s
    from public.splashes where id = p_splash;
  if not found then
    raise exception 'that splash is gone' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.my_categories where id = p_my_lane and user_id = uid) then
    raise exception 'that lane is not yours' using errcode = '42501';
  end if;

  if s.owner_id is not null and s.own_pool_id is not null and s.owner_id = uid then
    -- My pool record (0056): it keeps every placement and its With there,
    -- so members' sides keep the placement they hang off (0035's refusal
    -- guarded the drop this no longer makes); it takes a lane of mine and
    -- stops being held to its pool.
    perform set_config('weming.reshape', 'on', true);
    update public.splashes
       set own_pool_id = null,
           declared_lane_id = p_my_lane,
           pinned_at = null
     where id = p_splash;
    perform set_config('weming.reshape', 'off', true);
    return;
  end if;

  -- A joint record: 0035's, unchanged.
  if s.owner_id is null then
    pid := s.pool_id;
    perform public._require_member_0079(pid);
    perform public._require_only_mine_0079(p_splash, uid);
  else
    raise exception 'only a joint record or your pool record becomes yours this way'
      using errcode = '42501';
  end if;

  perform set_config('weming.reshape', 'on', true);
  delete from public.splash_placements where splash_id = p_splash;
  delete from private.joint_invitees_0079 where splash_id = p_splash and pool_id is null;
  update public.splashes
     set owner_id = uid,
         pool_id = null,
         pool_lane_id = null,
         own_pool_id = null,
         declared_lane_id = p_my_lane,
         pinned_at = null,
         joint_invite_all = false
   where id = p_splash;
  if p_place_on is not null then
    perform public._place_on_0079(p_splash, uid, p_my_lane, p_place_on);
  end if;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;
revoke all on function public.splash_to_mine(p_splash uuid, p_my_lane uuid, p_place_on uuid) from public, anon, authenticated, service_role;
grant execute on function public.splash_to_mine(p_splash uuid, p_my_lane uuid, p_place_on uuid) to authenticated;
grant execute on function public.splash_to_mine(p_splash uuid, p_my_lane uuid, p_place_on uuid) to service_role;

CREATE OR REPLACE FUNCTION public.visible_pool_photos(pids uuid[])
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(pid), '{}')
    from unnest(pids) as pid
   where auth.uid() is not null
     and exists (
       select 1 from public.pool_members m
        where m.pool_id = pid and m.user_id = auth.uid() and m.left_at is null
     );
$function$;
revoke all on function public.visible_pool_photos(pids uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.visible_pool_photos(pids uuid[]) to authenticated;
grant execute on function public.visible_pool_photos(pids uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.set_pool_photo(p_pool uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member_0079(p_pool);
  if p_on then
    if not exists (
      select 1 from storage.objects where bucket_id = 'pool-photos' and name = p_pool::text
    ) then
      raise exception 'no photo was uploaded for this pool' using errcode = 'P0002';
    end if;
    update public.pools
       set photo_path = p_pool::text, photo_version = coalesce(photo_version, 0) + 1
     where id = p_pool;
  else
    update public.pools set photo_path = null, photo_version = null where id = p_pool;
  end if;
end;
$function$;
revoke all on function public.set_pool_photo(p_pool uuid, p_on boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_pool_photo(p_pool uuid, p_on boolean) to authenticated;
grant execute on function public.set_pool_photo(p_pool uuid, p_on boolean) to service_role;

CREATE OR REPLACE FUNCTION public.splash_in_pool(sid uuid, pid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.splashes s
     where s.id = sid and s.owner_id is null and s.pool_id = pid
  ) or exists (
    select 1 from public.splash_placements p
     where p.splash_id = sid and p.pool_id = pid and p.shared
  );
$function$;
revoke all on function public.splash_in_pool(sid uuid, pid uuid) from public, anon, authenticated, service_role;
grant execute on function public.splash_in_pool(sid uuid, pid uuid) to authenticated;
grant execute on function public.splash_in_pool(sid uuid, pid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.move_pool_splash(p_splash uuid, p_pool_lane uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, pool_id, own_pool_id into s
    from public.splashes where id = p_splash;
  if not found then
    raise exception 'that splash is gone' using errcode = 'P0002';
  end if;

  if s.owner_id is null then
    pid := s.pool_id;
  elsif s.own_pool_id is not null then
    if s.owner_id <> uid then
      raise exception 'only its author moves a Just-mine splash' using errcode = '42501';
    end if;
    pid := s.own_pool_id;
  else
    raise exception 'only a pool''s own splash moves among its lanes' using errcode = '42501';
  end if;
  perform public._require_member_0079(pid);

  if not exists (select 1 from public.pool_lanes where id = p_pool_lane and pool_id = pid) then
    raise exception 'that lane is not in this pool' using errcode = '42501';
  end if;

  if s.owner_id is null then
    -- Its ripples follow by inheritance: nothing of theirs to re-file.
    update public.splashes set pool_lane_id = p_pool_lane where id = p_splash;
  else
    update public.splash_placements
       set pool_lane_id = p_pool_lane, updated_at = now()
     where splash_id = p_splash and pool_id = pid;
  end if;
end;
$function$;
revoke all on function public.move_pool_splash(p_splash uuid, p_pool_lane uuid) from public, anon, authenticated, service_role;
grant execute on function public.move_pool_splash(p_splash uuid, p_pool_lane uuid) to authenticated;
grant execute on function public.move_pool_splash(p_splash uuid, p_pool_lane uuid) to service_role;

CREATE OR REPLACE FUNCTION public._ripple_pools(rid uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.pool_id
    from public.ripples r
    join public.splashes s on s.id = r.splash_id
   where r.id = rid and s.owner_id is null and s.pool_id is not null
  union
  select p.pool_id
    from public.ripples r
    join public.splash_placements p on p.splash_id = r.splash_id and p.shared
   where r.id = rid
     and (r.thread_pool_id is null or p.pool_id = r.thread_pool_id);
$function$;
revoke all on function public._ripple_pools(rid uuid) from public, anon, authenticated, service_role;
grant execute on function public._ripple_pools(rid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.add_reply(p_ripple uuid, p_body text, p_id uuid DEFAULT NULL::uuid, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  if not public.can_respond(p_ripple) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  insert into public.ripple_replies (id, ripple_id, author_id, body)
  values (coalesce(p_id, gen_random_uuid()), p_ripple, uid, btrim(coalesce(p_body, '')))
  returning id into rid;
  return rid;
end;
$function$;
revoke all on function public.add_reply(p_ripple uuid, p_body text, p_id uuid, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.add_reply(p_ripple uuid, p_body text, p_id uuid, _compat_0079 boolean) to authenticated;
grant execute on function public.add_reply(p_ripple uuid, p_body text, p_id uuid, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_replies_for(p_ripples uuid[])
 RETURNS TABLE(id uuid, ripple_id uuid, author_id uuid, body text, created_at timestamp with time zone, edited_at timestamp with time zone, hidden boolean, former boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id,
         r.ripple_id,
         r.author_id,
         case when r.hidden_at is null
                or r.author_id = auth.uid()
                or public.ripple_author(r.ripple_id) = auth.uid()
              then r.body end,
         r.created_at,
         r.edited_at,
         r.hidden_at is not null,
         public.responder_former(r.ripple_id, r.author_id)
    from public.ripple_replies r
   where r.ripple_id = any(p_ripples)
     and public.response_readable(r.ripple_id, r.author_id, r.thread_pool_id, r.thread_closed)
     -- From no pool: to its writer, the record's owner, alone (H77).
     and (r.thread_pool_id is not null or r.thread_closed or r.author_id = auth.uid())
   order by r.created_at, r.id;
$function$;
revoke all on function public.ripple_replies_for(p_ripples uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.ripple_replies_for(p_ripples uuid[]) to authenticated;
grant execute on function public.ripple_replies_for(p_ripples uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.set_splash_lane(p_splash uuid, p_my_lane uuid, p_place_on uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.splashes
     where id = p_splash and owner_id = uid and own_pool_id is null
  ) then
    raise exception 'only your own splash changes lane this way' using errcode = '42501';
  end if;
  if p_my_lane is not null
     and not exists (select 1 from public.my_categories where id = p_my_lane and user_id = uid) then
    raise exception 'that lane is not yours' using errcode = '42501';
  end if;

  -- Sharing is per record (0033): every placement stays where it is.
  update public.splashes set declared_lane_id = p_my_lane where id = p_splash;
  if p_place_on is not null then
    perform public._place_on_0079(p_splash, uid, p_my_lane, p_place_on);
  end if;
end;
$function$;
revoke all on function public.set_splash_lane(p_splash uuid, p_my_lane uuid, p_place_on uuid) from public, anon, authenticated, service_role;
grant execute on function public.set_splash_lane(p_splash uuid, p_my_lane uuid, p_place_on uuid) to authenticated;
grant execute on function public.set_splash_lane(p_splash uuid, p_my_lane uuid, p_place_on uuid) to service_role;

CREATE OR REPLACE FUNCTION public._settle_lane_default(cid uuid, pid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (
    select 1 from public.lane_mappings
     where my_category_id = cid and pool_id = pid and is_default
  ) then
    update public.lane_mappings
       set is_default = true, share_by_default = false
     where id = (
       select id from public.lane_mappings
        where my_category_id = cid and pool_id = pid
        order by created_at, id
        limit 1
     );
  end if;
end;
$function$;
revoke all on function public._settle_lane_default(cid uuid, pid uuid) from public, anon, authenticated, service_role;
grant execute on function public._settle_lane_default(cid uuid, pid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._home_lane_for(sid uuid, uid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.my_category_id
    from public.splashes s
    join public.lane_mappings m
      on m.pool_lane_id = coalesce(
           s.pool_lane_id,
           (select p.pool_lane_id from public.splash_placements p
             where p.splash_id = s.id and p.pool_id = s.own_pool_id)
         )
   where s.id = sid
     and m.user_id = uid
     and m.is_home;
$function$;
revoke all on function public._home_lane_for(sid uuid, uid uuid) from public, anon, authenticated, service_role;
grant execute on function public._home_lane_for(sid uuid, uid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._joint_pool(sid uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select pool_id from public.splashes where id = sid and owner_id is null;
$function$;
revoke all on function public._joint_pool(sid uuid) from public, anon, authenticated, service_role;
grant execute on function public._joint_pool(sid uuid) to authenticated;
grant execute on function public._joint_pool(sid uuid) to service_role;

CREATE OR REPLACE FUNCTION public.add_joint_invitees(p_splash uuid, p_users uuid[], p_everyone boolean DEFAULT false, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid := public._joint_pool(p_splash);
begin
  if pid is null then
    raise exception 'only a joint record is together' using errcode = '42501';
  end if;
  perform public._require_member_0079(pid);
  if exists (
    select 1 from unnest(coalesce(p_users, '{}'::uuid[])) u
     where not exists (
       select 1 from public.pool_members
        where pool_id = pid and user_id = u and left_at is null
     )
  ) then
    raise exception 'Only members of this Pool can be together here.' using errcode = '42501';
  end if;
  insert into private.joint_invitees_0079 (splash_id, user_id)
  select p_splash, u from unnest(coalesce(p_users, '{}'::uuid[])) u
  on conflict do nothing;
  if coalesce(p_everyone, false) then
    update public.splashes set joint_invite_all = true
     where id = p_splash and not joint_invite_all;
  end if;
end;
$function$;
revoke all on function public.add_joint_invitees(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.add_joint_invitees(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) to authenticated;
grant execute on function public.add_joint_invitees(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.transfer_pool_owner(p_pool uuid, p_to uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_owner_0079(p_pool);
begin
  if p_to is null or p_to = uid or not exists (
    select 1 from public.pool_members
     where pool_id = p_pool and user_id = p_to and left_at is null
  ) then
    raise exception 'Pick someone who is in this Pool.' using errcode = '22023';
  end if;
  update public.pools set owner_id = p_to where id = p_pool;
  -- In-app only: written as already pushed, so the dispatcher never claims it.
  insert into private.notifications_0079 (recipient_id, type, pool_id, actor_id, pushed_at)
  values (p_to, 'owner', p_pool, uid, now());
end;
$function$;
revoke all on function public.transfer_pool_owner(p_pool uuid, p_to uuid) from public, anon, authenticated, service_role;
grant execute on function public.transfer_pool_owner(p_pool uuid, p_to uuid) to authenticated;
grant execute on function public.transfer_pool_owner(p_pool uuid, p_to uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_pool_invite_all(p_pool uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member_0079(p_pool);
  update public.pools set invite_all_by_default = coalesce(p_on, false) where id = p_pool;
end;
$function$;
revoke all on function public.set_pool_invite_all(p_pool uuid, p_on boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_pool_invite_all(p_pool uuid, p_on boolean) to authenticated;
grant execute on function public.set_pool_invite_all(p_pool uuid, p_on boolean) to service_role;

CREATE OR REPLACE FUNCTION public.joint_together(p_splashes uuid[], _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS TABLE(splash_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id, m.user_id
    from public.splashes s
    join public.pool_members m on m.pool_id = s.pool_id and m.left_at is null
   where s.id = any (p_splashes)
     and s.owner_id is null
     and public.is_current_member(s.pool_id)
     and (
       s.joint_invite_all
       or exists (
         select 1 from private.joint_invitees_0079 i
          where i.splash_id = s.id and i.pool_id is null and i.user_id = m.user_id
       )
     );
$function$;
revoke all on function public.joint_together(p_splashes uuid[], _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.joint_together(p_splashes uuid[], _compat_0079 boolean) to authenticated;
grant execute on function public.joint_together(p_splashes uuid[], _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public._teardown_pool(p_pool uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pool public.pools%rowtype;
  grp record;
  shell record;
  writer uuid;
  lane_name text;
  n integer;
  cid uuid;
  made jsonb := '{}'::jsonb;
  sid uuid;
  rec_id uuid;
begin
  select * into pool from public.pools where id = p_pool for update;
  if pool.id is null then
    raise exception 'no such pool' using errcode = 'P0002';
  end if;
  perform set_config('weming.pool_teardown', 'on', true);

  -- One lane per author per pool lane that holds anything of theirs with no
  -- lane of theirs to go to: pool records, joint ripples whose pool lane has
  -- no home lane of theirs (0033), and members' ripples on someone's record
  -- shared here, likewise (0035).
  for grp in
    select x.author, l.id as pool_lane_id, l.name, l.icon
      from (
        select s.owner_id as author, sp.pool_lane_id
          from public.splashes s
          join public.splash_placements sp on sp.splash_id = s.id and sp.pool_id = p_pool
         where s.own_pool_id = p_pool
           and not exists (select 1 from private.home_filing_0079 f
                            where f.user_id = s.owner_id and f.splash_id = s.id)
        union
        select r.author_id, s.pool_lane_id
          from public.ripples r
          join public.splashes s on s.id = r.splash_id
         where s.pool_id = p_pool and s.owner_id is null
           and r.author_id is not null
           and public._home_lane_for(s.id, r.author_id) is null
           and not exists (select 1 from private.home_filing_0079 f
                            where f.user_id = r.author_id and f.splash_id = s.id)
        union
        select r.author_id, sp.pool_lane_id
          from public.ripples r
          join public.splash_placements sp
            on sp.splash_id = r.splash_id and sp.pool_id = r.thread_pool_id
         where r.thread_pool_id = p_pool
           and not exists (select 1 from private.home_filing_0079 f
                            where f.user_id = r.author_id and f.splash_id = r.splash_id)
           and not exists (
             select 1 from public.lane_mappings m
              where m.user_id = r.author_id and m.pool_lane_id = sp.pool_lane_id and m.is_home
           )
      ) x
      join public.pool_lanes l on l.id = x.pool_lane_id
  loop
    lane_name := grp.name;
    if exists (select 1 from public.my_categories where user_id = grp.author and name = lane_name) then
      lane_name := grp.name || ' (' || pool.name || ')';
      n := 2;
      while exists (select 1 from public.my_categories where user_id = grp.author and name = lane_name) loop
        lane_name := grp.name || ' (' || pool.name || ' ' || n || ')';
        n := n + 1;
      end loop;
    end if;
    insert into public.my_categories (user_id, name, icon, position)
    values (
      grp.author,
      lane_name,
      grp.icon,
      coalesce((select max(position) + 1 from public.my_categories where user_id = grp.author), 0)
    )
    returning id into cid;
    made := made || jsonb_build_object(grp.author || ':' || grp.pool_lane_id, cid);
  end loop;

  -- Pool records (once Just mine): into that lane.
  for grp in
    select s.id, s.owner_id as author, sp.pool_lane_id, l.name, l.icon
      from public.splashes s
      join public.splash_placements sp on sp.splash_id = s.id and sp.pool_id = p_pool
      join public.pool_lanes l on l.id = sp.pool_lane_id
     where s.own_pool_id = p_pool
  loop
    cid := coalesce(
      (select f.my_lane_id from private.home_filing_0079 f
        where f.user_id = grp.author and f.splash_id = grp.id),
      (made ->> (grp.author || ':' || grp.pool_lane_id))::uuid
    );
    update public.splashes set own_pool_id = null, declared_lane_id = cid where id = grp.id;
    insert into public.splash_origins (splash_id, pool_name, pool_lane_name, pool_lane_icon)
    values (grp.id, pool.name, grp.name, grp.icon);
  end loop;

  -- Joint splashes: each author's ripples become one post of theirs, with
  -- the joint splash's title, icon and range.
  for shell in
    select s.*, l.name as lane_name, l.icon as lane_icon
      from public.splashes s
      join public.pool_lanes l on l.id = s.pool_lane_id
     where s.pool_id = p_pool and s.owner_id is null
  loop
    for writer in
      select distinct author_id from public.ripples
       where splash_id = shell.id and author_id is not null
    loop
      cid := coalesce(
        (select f.my_lane_id from private.home_filing_0079 f
          where f.user_id = writer and f.splash_id = shell.id),
        public._home_lane_for(shell.id, writer),
        (made ->> (writer || ':' || shell.pool_lane_id))::uuid
      );
      insert into public.splashes
        (owner_id, title, icon, declared_start, declared_end, declared_lane_id, created_at)
      values (
        writer,
        shell.title,
        shell.icon,
        shell.declared_start,
        shell.declared_end,
        cid,
        (select min(created_at) from public.ripples where splash_id = shell.id and author_id = writer)
      )
      returning id into sid;
      update public.ripples set splash_id = sid where splash_id = shell.id and author_id = writer;
      insert into public.splash_origins (splash_id, pool_name, pool_lane_name, pool_lane_icon)
      values (sid, pool.name, shell.lane_name, shell.lane_icon);
    end loop;
    delete from public.splashes where id = shell.id;
  end loop;

  -- Members' ripples on records shared here (0035, Yoonji, in the session):
  -- back to each author as a post of one per (record, author), titled like
  -- the record, in the lane made above (or their home lane). The record
  -- loses this placement with the pool, as any shared record does.
  for rec_id in
    select distinct splash_id from public.ripples where thread_pool_id = p_pool
  loop
    perform public._detach_thread_0079(rec_id, p_pool, made);
  end loop;

  -- Shared splashes: untouched, but for where they came from.
  insert into public.splash_origins (splash_id, pool_name, pool_lane_name, pool_lane_icon)
  select sp.splash_id,
         coalesce(sp.origin_pool_name, pool.name),
         coalesce(sp.origin_pool_lane_name, l.name),
         coalesce(sp.origin_pool_lane_icon, l.icon)
    from public.splash_placements sp
    join public.pool_lanes l on l.id = sp.pool_lane_id
   where sp.pool_id = p_pool
     and sp.shared
     and not exists (select 1 from public.splash_origins o where o.splash_id = sp.splash_id
                      and o.pool_name = pool.name and o.recorded_at = now());

  delete from public.pools where id = p_pool;
end;
$function$;
revoke all on function public._teardown_pool(p_pool uuid) from public, anon, authenticated, service_role;
grant execute on function public._teardown_pool(p_pool uuid) to service_role;

CREATE OR REPLACE FUNCTION public.create_together_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member_0079(p_pool);
  sid uuid;
begin
  if not exists (select 1 from public.pool_lanes where id = p_pool_lane and pool_id = p_pool) then
    raise exception 'pool lane is not in this pool' using errcode = '42501';
  end if;

  insert into public.splashes
    (id, owner_id, pool_id, pool_lane_id, created_by, title, icon, declared_start, joint_invite_all)
  values (
    coalesce(p_id, gen_random_uuid()),
    null,
    p_pool,
    p_pool_lane,
    uid,
    coalesce(btrim(p_title), ''),
    nullif(btrim(coalesce(p_icon, '')), ''),
    p_declared_start,
    coalesce(p_invite_all, false)
  )
  returning id into sid;
  insert into private.joint_invitees_0079 (splash_id, user_id) values (sid, uid);
  return sid;
end;
$function$;
revoke all on function public.create_together_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean) from public, anon, authenticated, service_role;
grant execute on function public.create_together_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean) to authenticated;
grant execute on function public.create_together_splash(p_id uuid, p_pool uuid, p_pool_lane uuid, p_title text, p_icon text, p_declared_start date, p_invite_all boolean) to service_role;

CREATE OR REPLACE FUNCTION public.splash_to_together(p_splash uuid, p_pool_lane uuid, p_invite_all boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  s record;
  pid uuid;
begin
  select id, owner_id, own_pool_id into s from public.splashes where id = p_splash;
  if not found then
    raise exception 'that splash is gone' using errcode = 'P0002';
  end if;
  if s.owner_id is distinct from uid then
    raise exception 'only its author makes a splash joint' using errcode = '42501';
  end if;
  select pool_id into pid from public.pool_lanes where id = p_pool_lane;
  if pid is null then
    raise exception 'no such pool lane' using errcode = '42501';
  end if;
  perform public._require_member_0079(pid);
  if s.own_pool_id is not null and s.own_pool_id <> pid then
    raise exception 'a pool record stays in its pool' using errcode = '42501';
  end if;
  perform public._require_only_mine_0079(p_splash, uid);

  perform set_config('weming.reshape', 'on', true);
  -- Every pool it was shared to lets go of it; a joint splash is the pool's own.
  delete from public.splash_placements where splash_id = p_splash;
  delete from public.splash_origins where splash_id = p_splash;
  update public.splashes
     set owner_id = null,
         own_pool_id = null,
         pool_id = pid,
         pool_lane_id = p_pool_lane,
         created_by = uid,
         declared_lane_id = null,
         session_id = null,
         pinned_at = null,
         joint_invite_all = coalesce(p_invite_all, false)
   where id = p_splash;
  insert into private.joint_invitees_0079 (splash_id, user_id) values (p_splash, uid)
  on conflict do nothing;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;
revoke all on function public.splash_to_together(p_splash uuid, p_pool_lane uuid, p_invite_all boolean) from public, anon, authenticated, service_role;
grant execute on function public.splash_to_together(p_splash uuid, p_pool_lane uuid, p_invite_all boolean) to authenticated;
grant execute on function public.splash_to_together(p_splash uuid, p_pool_lane uuid, p_invite_all boolean) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_writable(sid uuid, tp uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when tp is null then public.splash_writable(sid)
    else exists (
      select 1
        from public.splashes s
        join public.splash_placements p on p.splash_id = s.id and p.pool_id = tp
       where s.id = sid
         and s.owner_id is not null
         and s.owner_id <> auth.uid()
         and p.shared
         and public.is_current_member(tp)
         and (
           p.invite_all
           or exists (
             select 1 from private.joint_invitees_0079 i
              where i.splash_id = sid and i.pool_id = tp and i.user_id = auth.uid()
           )
         )
    )
  end;
$function$;
revoke all on function public.ripple_writable(sid uuid, tp uuid) from public, anon, authenticated, service_role;
grant execute on function public.ripple_writable(sid uuid, tp uuid) to authenticated;
grant execute on function public.ripple_writable(sid uuid, tp uuid) to service_role;

CREATE OR REPLACE FUNCTION public.placement_together(p_splashes uuid[], _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS TABLE(splash_id uuid, pool_id uuid, user_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.splash_id, p.pool_id, m.user_id
    from public.splash_placements p
    join public.splashes s on s.id = p.splash_id
    join public.pool_members m on m.pool_id = p.pool_id and m.left_at is null
   where p.splash_id = any (p_splashes)
     and s.owner_id is not null
     and m.user_id <> s.owner_id
     and (s.owner_id = auth.uid() or (p.shared and public.is_current_member(p.pool_id)))
     and (
       p.invite_all
       or exists (
         select 1 from private.joint_invitees_0079 i
          where i.splash_id = p.splash_id and i.pool_id = p.pool_id and i.user_id = m.user_id
       )
     );
$function$;
revoke all on function public.placement_together(p_splashes uuid[], _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.placement_together(p_splashes uuid[], _compat_0079 boolean) to authenticated;
grant execute on function public.placement_together(p_splashes uuid[], _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.set_placement_together(p_splash uuid, p_pool uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  picks uuid[] := coalesce(p_users, '{}'::uuid[]);
begin
  if not exists (select 1 from public.splashes where id = p_splash and owner_id = uid) then
    raise exception 'only its author sets who it is with' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.splash_placements where splash_id = p_splash and pool_id = p_pool
  ) then
    raise exception 'it is not shared to that pool' using errcode = '42501';
  end if;
  perform public._require_member_0079(p_pool);
  if exists (
    select 1 from unnest(picks) u
     where u = uid
        or not exists (
          select 1 from public.pool_members
           where pool_id = p_pool and user_id = u and left_at is null
        )
  ) then
    raise exception 'Only members of this Pool can be together here.' using errcode = '42501';
  end if;
  delete from private.joint_invitees_0079
   where splash_id = p_splash and pool_id = p_pool and user_id <> all (picks);
  insert into private.joint_invitees_0079 (splash_id, pool_id, user_id)
  select p_splash, p_pool, u from unnest(picks) u
  on conflict do nothing;
  update public.splash_placements
     set invite_all = coalesce(p_everyone, false)
   where splash_id = p_splash and pool_id = p_pool;
end;
$function$;
revoke all on function public.set_placement_together(p_splash uuid, p_pool uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_placement_together(p_splash uuid, p_pool uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) to authenticated;
grant execute on function public.set_placement_together(p_splash uuid, p_pool uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.my_thread_ripples()
 RETURNS TABLE(ripple_id uuid, splash_id uuid, owner_id uuid, title text, icon text, declared_start date, declared_end date, pool_id uuid, pool_name text, pool_lane_id uuid, pool_lane_name text, pool_lane_icon text, shared boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, s.id, s.owner_id, s.title, s.icon, s.declared_start, s.declared_end,
         p.pool_id, po.name, p.pool_lane_id, l.name, l.icon, p.shared
    from public.ripples r
    join public.splashes s on s.id = r.splash_id
    join public.splash_placements p on p.splash_id = r.splash_id and p.pool_id = r.thread_pool_id
    left join public.pools po on po.id = p.pool_id
    left join public.pool_lanes l on l.id = p.pool_lane_id
   where r.author_id = auth.uid()
     and r.thread_pool_id is not null;
$function$;
revoke all on function public.my_thread_ripples() from public, anon, authenticated, service_role;
grant execute on function public.my_thread_ripples() to authenticated;
grant execute on function public.my_thread_ripples() to service_role;

CREATE OR REPLACE FUNCTION public.set_pool_on_home(p_pool uuid, p_on boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_member_0079(p_pool);
begin
  update public.pool_members
     set on_home = coalesce(p_on, true)
   where pool_id = p_pool and user_id = uid;
end;
$function$;
revoke all on function public.set_pool_on_home(p_pool uuid, p_on boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_pool_on_home(p_pool uuid, p_on boolean) to authenticated;
grant execute on function public.set_pool_on_home(p_pool uuid, p_on boolean) to service_role;

CREATE OR REPLACE FUNCTION public.my_left_pool_ripples()
 RETURNS TABLE(ripple_id uuid, pool_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, s.pool_id
    from public.ripples r
    join public.splashes s on s.id = r.splash_id
   where r.author_id = auth.uid()
     and r.thread_pool_id is null
     and s.owner_id is null
     and s.pool_id is not null
     and not public.splash_in_my_pools(s.id);
$function$;
revoke all on function public.my_left_pool_ripples() from public, anon, authenticated, service_role;
grant execute on function public.my_left_pool_ripples() to authenticated;
grant execute on function public.my_left_pool_ripples() to service_role;

CREATE OR REPLACE FUNCTION public._settle_pool_owner(pid uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  heir uuid;
begin
  if exists (
    select 1 from public.pools pl
      join public.pool_members m on m.pool_id = pl.id and m.user_id = pl.owner_id
     where pl.id = pid and m.left_at is null
  ) then
    return 'kept';
  end if;
  select m.user_id into heir
    from public.pool_members m
   where m.pool_id = pid and m.left_at is null
   order by m.joined_at, m.user_id
   limit 1;
  if heir is not null then
    update public.pools set owner_id = heir where id = pid;
    return 'given';
  end if;
  perform public._teardown_pool(pid);
  return 'torn';
end;
$function$;
revoke all on function public._settle_pool_owner(pid uuid) from public, anon, authenticated, service_role;
grant execute on function public._settle_pool_owner(pid uuid) to service_role;

CREATE OR REPLACE FUNCTION public._pool_heir(pid uuid, leaving uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.user_id
    from public.pool_members m
   where m.pool_id = pid and m.left_at is null and m.user_id <> leaving
   order by m.joined_at, m.user_id
   limit 1;
$function$;
revoke all on function public._pool_heir(pid uuid, leaving uuid) from public, anon, authenticated, service_role;
grant execute on function public._pool_heir(pid uuid, leaving uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_joint_together(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid := public._joint_pool(p_splash);
  maker uuid;
  picks uuid[] := coalesce(p_users, '{}'::uuid[]);
begin
  if pid is null then
    raise exception 'only a joint record is together' using errcode = '42501';
  end if;
  perform public._require_member_0079(pid);
  select created_by into maker from public.splashes where id = p_splash;
  if maker is distinct from uid then
    raise exception 'Only its maker can change who it is with.' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(picks) u
     where not exists (
       select 1 from public.pool_members
        where pool_id = pid and user_id = u and left_at is null
     )
  ) then
    raise exception 'Only members of this Pool can be together here.' using errcode = '42501';
  end if;

  delete from private.joint_invitees_0079
   where splash_id = p_splash
     and pool_id is null
     and user_id <> maker
     and user_id <> all (picks);
  insert into private.joint_invitees_0079 (splash_id, user_id)
  select p_splash, u from unnest(picks) u
  on conflict do nothing;

  -- hold_joint_invite_all keeps Everyone on against any other write; the
  -- maker's set is the one path that may turn it off (0022's reshape flag).
  perform set_config('weming.reshape', 'on', true);
  update public.splashes
     set joint_invite_all = coalesce(p_everyone, false)
   where id = p_splash;
  perform set_config('weming.reshape', 'off', true);
end;
$function$;
revoke all on function public.set_joint_together(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_joint_together(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) to authenticated;
grant execute on function public.set_joint_together(p_splash uuid, p_users uuid[], p_everyone boolean, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.remove_pool_member(p_pool uuid, p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_owner_0079(p_pool);
begin
  if p_user = uid then
    raise exception 'You can''t remove yourself.' using errcode = '22023';
  end if;
  if p_user is null or not exists (
    select 1 from public.pool_members
     where pool_id = p_pool and user_id = p_user and left_at is null
  ) then
    raise exception 'They aren''t in this Pool.' using errcode = '22023';
  end if;
  perform public._leave_member_0079(p_pool, p_user, false);
  insert into public.pool_removed_members (pool_id, user_id, removed_by)
  values (p_pool, p_user, uid)
  on conflict (pool_id, user_id) do update
     set removed_by = excluded.removed_by, removed_at = now();
end;
$function$;
revoke all on function public.remove_pool_member(p_pool uuid, p_user uuid) from public, anon, authenticated, service_role;
grant execute on function public.remove_pool_member(p_pool uuid, p_user uuid) to authenticated;
grant execute on function public.remove_pool_member(p_pool uuid, p_user uuid) to service_role;

CREATE OR REPLACE FUNCTION public.set_board_layout(p_splash uuid, p_pool uuid, p_patch jsonb, p_clear text[] DEFAULT '{}'::text[], p_view text DEFAULT 'calendar'::text, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  -- auth.uid() itself: _require_uid is the definer functions' alone (0011).
  uid uuid := auth.uid();
  start jsonb := '{}'::jsonb;
  cur jsonb;
  nxt jsonb;
  media text[];
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_view is null or p_view not in ('calendar', 'lane', 'members') then
    raise exception 'no such view' using errcode = '22023';
  end if;
  if p_pool is null then
    select bl.layout into start
      from private.board_layouts_0079 bl
      join public.splashes s on s.id = bl.splash_id
     where bl.splash_id = p_splash
       and bl.scope = 'pool'
       and bl.view = p_view
       and s.owner_id is null
       and bl.pool_id = s.pool_id;
    insert into private.board_layouts_0079 (splash_id, scope, user_id, layout, view)
    values (p_splash, 'home', uid, coalesce(start, '{}'::jsonb), p_view)
    on conflict (splash_id, user_id, view) where scope = 'home' do nothing;
    select layout into cur from private.board_layouts_0079
     where splash_id = p_splash and scope = 'home' and user_id = uid and view = p_view
       for update;
  else
    insert into private.board_layouts_0079 (splash_id, scope, pool_id, layout, view)
    values (p_splash, 'pool', p_pool, '{}'::jsonb, p_view)
    on conflict (splash_id, pool_id, view) where scope = 'pool' do nothing;
    select layout into cur from private.board_layouts_0079
     where splash_id = p_splash and scope = 'pool' and pool_id = p_pool and view = p_view
       for update;
  end if;

  if cur is null then
    raise exception 'that layout is not yours to set' using errcode = '42501';
  end if;

  select coalesce(array_agg(m), '{}'::text[]) into media
    from public.ripples r, unnest(r.media) m
   where r.splash_id = p_splash;

  nxt := public._board_layout_prune(
    public._board_layout_clear(public._board_layout_merge(cur, p_patch), p_clear),
    media
  );

  if p_pool is null then
    update private.board_layouts_0079 set layout = nxt
     where splash_id = p_splash and scope = 'home' and user_id = uid and view = p_view;
  else
    update private.board_layouts_0079 set layout = nxt
     where splash_id = p_splash and scope = 'pool' and pool_id = p_pool and view = p_view;
  end if;
  return nxt;
end;
$function$;
revoke all on function public.set_board_layout(p_splash uuid, p_pool uuid, p_patch jsonb, p_clear text[], p_view text, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.set_board_layout(p_splash uuid, p_pool uuid, p_patch jsonb, p_clear text[], p_view text, _compat_0079 boolean) to authenticated;
grant execute on function public.set_board_layout(p_splash uuid, p_pool uuid, p_patch jsonb, p_clear text[], p_view text, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.pool_creator_is_me(pid uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select auth.uid() is not null
     and exists (select 1 from public.pools p where p.id = pid and p.owner_id = auth.uid());
$function$;
revoke all on function public.pool_creator_is_me(pid uuid) from public, anon, authenticated, service_role;
grant execute on function public.pool_creator_is_me(pid uuid) to authenticated;
grant execute on function public.pool_creator_is_me(pid uuid) to service_role;

CREATE OR REPLACE FUNCTION private.response_ripple_pools()
 RETURNS TABLE(ripple_id uuid, pool_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, s.pool_id
    from public.ripples r
    join public.splashes s on s.id = r.splash_id
   where s.owner_id is null and s.pool_id is not null
  union
  select r.id, p.pool_id
    from public.ripples r
    join public.splash_placements p on p.splash_id = r.splash_id and p.shared
   where r.thread_pool_id is null or p.pool_id = r.thread_pool_id;
$function$;
revoke all on function private.response_ripple_pools() from public, anon, authenticated, service_role;
grant execute on function private.response_ripple_pools() to authenticated;
grant execute on function private.response_ripple_pools() to anon;

CREATE OR REPLACE FUNCTION private.response_ripples()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select v.id
    from (select private.my_ripples() as id union select private.pool_ripples()) v
   where auth.uid() is not null
     and (v.id not in (select private.locked_ripples()) or v.id in (select private.my_ripples()));
$function$;
revoke all on function private.response_ripples() from public, anon, authenticated, service_role;
grant execute on function private.response_ripples() to authenticated;
grant execute on function private.response_ripples() to anon;

CREATE OR REPLACE FUNCTION private.ripples_on_my_records()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id from public.ripples r
    join public.splashes s on s.id = r.splash_id
   where s.owner_id = auth.uid();
$function$;
revoke all on function private.ripples_on_my_records() from public, anon, authenticated, service_role;
grant execute on function private.ripples_on_my_records() to authenticated;
grant execute on function private.ripples_on_my_records() to anon;

CREATE OR REPLACE FUNCTION private.pool_splash_pairs()
 RETURNS TABLE(splash_id uuid, pool_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id, s.pool_id from public.splashes s
   where s.owner_id is null and s.pool_id in (select private.my_pools())
  union
  select p.splash_id, p.pool_id from public.splash_placements p
   where p.shared and p.pool_id in (select private.my_pools());
$function$;
revoke all on function private.pool_splash_pairs() from public, anon, authenticated, service_role;
grant execute on function private.pool_splash_pairs() to authenticated;
grant execute on function private.pool_splash_pairs() to anon;

CREATE OR REPLACE FUNCTION private.my_pools_joint_splashes()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id from public.splashes s
   where s.owner_id is null and s.pool_id in (select private.my_pools());
$function$;
revoke all on function private.my_pools_joint_splashes() from public, anon, authenticated, service_role;
grant execute on function private.my_pools_joint_splashes() to authenticated;
grant execute on function private.my_pools_joint_splashes() to anon;

CREATE OR REPLACE FUNCTION private.my_pools()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.pool_id from public.pool_members m
   where m.user_id = auth.uid() and m.left_at is null;
$function$;
revoke all on function private.my_pools() from public, anon, authenticated, service_role;
grant execute on function private.my_pools() to authenticated;
grant execute on function private.my_pools() to anon;

CREATE OR REPLACE FUNCTION public._notification_pool(rid uuid, actor uuid, recipient uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.ripples%rowtype;
  s public.splashes%rowtype;
  pid uuid;
begin
  select * into r from public.ripples where id = rid;
  if r.id is null or r.splash_id is null then
    return null;
  end if;
  select * into s from public.splashes where id = r.splash_id;
  if r.thread_pool_id is not null then
    pid := r.thread_pool_id;
    if not exists (
      select 1 from public.splash_placements p
       where p.splash_id = s.id and p.pool_id = pid and p.shared
    ) then
      return null;
    end if;
  elsif s.owner_id is null then
    pid := s.pool_id;
  else
    select p.pool_id into pid
      from public.splash_placements p
      join public.pool_members mr
        on mr.pool_id = p.pool_id and mr.user_id = recipient and mr.left_at is null
     where p.splash_id = s.id
       and p.shared
       and exists (
         select 1 from public.pool_members ma
          where ma.pool_id = p.pool_id and ma.user_id = actor and ma.left_at is null
       )
     order by mr.joined_at, p.pool_id
     limit 1;
    return pid;
  end if;
  if pid is null or not exists (
    select 1 from public.pool_members m
     where m.pool_id = pid and m.user_id = recipient and m.left_at is null
  ) then
    return null;
  end if;
  return pid;
end;
$function$;
revoke all on function public._notification_pool(rid uuid, actor uuid, recipient uuid) from public, anon, authenticated, service_role;
grant execute on function public._notification_pool(rid uuid, actor uuid, recipient uuid) to service_role;

CREATE OR REPLACE FUNCTION public.my_notification_value(p_pool uuid, p_type text, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when auth.uid() is null then null
              else public._notification_value_0079(auth.uid(), p_pool, p_type) end;
$function$;
revoke all on function public.my_notification_value(p_pool uuid, p_type text, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.my_notification_value(p_pool uuid, p_type text, _compat_0079 boolean) to authenticated;
grant execute on function public.my_notification_value(p_pool uuid, p_type text, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION private.my_splashes()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id from public.splashes s where s.owner_id = auth.uid();
$function$;
revoke all on function private.my_splashes() from public, anon, authenticated, service_role;
grant execute on function private.my_splashes() to authenticated;
grant execute on function private.my_splashes() to anon;

CREATE OR REPLACE FUNCTION private.my_ripples()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id from public.ripples r where r.author_id = auth.uid();
$function$;
revoke all on function private.my_ripples() from public, anon, authenticated, service_role;
grant execute on function private.my_ripples() to authenticated;
grant execute on function private.my_ripples() to anon;

CREATE OR REPLACE FUNCTION private.my_owned_pools()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p.id from public.pools p where auth.uid() is not null and p.owner_id = auth.uid();
$function$;
revoke all on function private.my_owned_pools() from public, anon, authenticated, service_role;
grant execute on function private.my_owned_pools() to authenticated;
grant execute on function private.my_owned_pools() to anon;

CREATE OR REPLACE FUNCTION public.add_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
begin
  if not public.can_respond(p_ripple) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  insert into public.ripple_replies (id, ripple_id, author_id, body, thread_pool_id)
  values (coalesce(p_id, gen_random_uuid()), p_ripple, uid, btrim(coalesce(p_body, '')), p_pool)
  returning id into rid;
  return rid;
end;
$function$;
revoke all on function public.add_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.add_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, _compat_0079 boolean) to authenticated;
grant execute on function public.add_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION private.locked_ripples()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select a.ripple_id from public.ripple_audience a where a.target_type = 'lock'
  union
  select r.id from public.ripples r
    join public.ripple_audience a on a.ripple_id = r.parent_ripple_id and a.target_type = 'lock';
$function$;
revoke all on function private.locked_ripples() from public, anon, authenticated, service_role;
grant execute on function private.locked_ripples() to authenticated;
grant execute on function private.locked_ripples() to anon;

CREATE OR REPLACE FUNCTION private.pool_splashes()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id from public.splashes s
   where s.owner_id is null and s.pool_id in (select private.my_pools())
  union
  select p.splash_id
    from public.splash_placements p
    join public.splashes s on s.id = p.splash_id
   where p.shared
     and p.pool_id in (select private.my_pools())
     and (p.pool_id, s.owner_id) in (select * from private.visible_members_0079());
$function$;
revoke all on function private.pool_splashes() from public, anon, authenticated, service_role;
grant execute on function private.pool_splashes() to authenticated;
grant execute on function private.pool_splashes() to anon;

CREATE OR REPLACE FUNCTION private.pool_ripples()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id
    from public.ripples r
    join public.splashes s on s.id = r.splash_id
   where r.id not in (select private.locked_ripples())
     and (
       (s.owner_id is null
         and s.pool_id in (select private.my_pools())
         and (r.author_id is null
           or (s.pool_id, r.author_id) in (select * from private.visible_members_0079())))
       or (s.owner_id = r.author_id and s.id in (select private.pool_splashes()))
       or (r.thread_pool_id is not null
         and s.owner_id is not null
         and (r.author_id is null
           or (r.thread_pool_id, r.author_id) in (select * from private.visible_members_0079()))
         and (
           s.owner_id = auth.uid()
           or (r.thread_pool_id in (select private.my_pools())
             and (r.thread_pool_id, s.owner_id) in (select * from private.visible_members_0079())
             and exists (
               select 1 from public.splash_placements p
                where p.splash_id = s.id and p.pool_id = r.thread_pool_id and p.shared
             ))
         ))
       or (s.owner_id is null
         and r.author_id is not null
         and exists (
           select 1 from public.splash_placements p
             join public.splashes o on o.id = p.splash_id
            where p.handed_to = s.id
              and o.owner_id = auth.uid()
              and r.created_at <= p.handed_at
         ))
     );
$function$;
revoke all on function private.pool_ripples() from public, anon, authenticated, service_role;
grant execute on function private.pool_ripples() to authenticated;
grant execute on function private.pool_ripples() to anon;

CREATE OR REPLACE FUNCTION public.move_to_home(p_splash uuid, p_my_lane uuid, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
begin
  if not exists (
    select 1 from public.splashes
     where id = p_splash and owner_id = uid and own_pool_id is not null
  ) then
    raise exception 'only your record written in a pool moves to Home' using errcode = '42501';
  end if;
  if not exists (select 1 from public.my_categories where id = p_my_lane and user_id = uid) then
    raise exception 'that lane is not yours' using errcode = '42501';
  end if;
  perform set_config('weming.reshape', 'on', true);
  update public.splashes
     set own_pool_id = null, declared_lane_id = p_my_lane
   where id = p_splash;
  perform set_config('weming.reshape', 'off', true);
  delete from private.home_filing_0079 where user_id = uid and splash_id = p_splash;
end;
$function$;
revoke all on function public.move_to_home(p_splash uuid, p_my_lane uuid, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.move_to_home(p_splash uuid, p_my_lane uuid, _compat_0079 boolean) to authenticated;
grant execute on function public.move_to_home(p_splash uuid, p_my_lane uuid, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.set_pool_theme(p_pool uuid, p_theme text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member_0079(p_pool);
  if p_theme is not null and not public._theme_color_ok(p_theme) then
    raise exception 'no such colour' using errcode = '22023';
  end if;
  update public.pools set theme = p_theme where id = p_pool;
end;
$function$;
revoke all on function public.set_pool_theme(p_pool uuid, p_theme text) from public, anon, authenticated, service_role;
grant execute on function public.set_pool_theme(p_pool uuid, p_theme text) to authenticated;
grant execute on function public.set_pool_theme(p_pool uuid, p_theme text) to service_role;

CREATE OR REPLACE FUNCTION public.is_pool_member_object(object_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.pool_members m
     where m.pool_id::text = object_name
       and m.user_id = auth.uid()
       and m.left_at is null
  );
$function$;
revoke all on function public.is_pool_member_object(object_name text) from public, anon, authenticated, service_role;
grant execute on function public.is_pool_member_object(object_name text) to authenticated;
grant execute on function public.is_pool_member_object(object_name text) to service_role;

CREATE OR REPLACE FUNCTION public.set_pool_theme(p_pool uuid, p_theme text, p_mode text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public._require_member_0079(p_pool);
  if p_theme is not null and not public._theme_color_ok(p_theme) then
    raise exception 'no such colour' using errcode = '22023';
  end if;
  if p_mode is not null and p_mode not in ('dark', 'light', 'pastel') then
    raise exception 'no such mode' using errcode = '22023';
  end if;
  update public.pools
    set theme = p_theme,
        theme_mode = case when p_theme is null then null else p_mode end
    where id = p_pool;
end;
$function$;
revoke all on function public.set_pool_theme(p_pool uuid, p_theme text, p_mode text) from public, anon, authenticated, service_role;
grant execute on function public.set_pool_theme(p_pool uuid, p_theme text, p_mode text) to authenticated;
grant execute on function public.set_pool_theme(p_pool uuid, p_theme text, p_mode text) to service_role;

CREATE OR REPLACE FUNCTION public.join_pool(p_token text, p_links jsonb, p_include_history boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  pid uuid := public._invite_pool(p_token);
begin
  if pid is null then
    raise exception 'This invite link is no longer valid.' using errcode = '42501';
  end if;

  if exists (select 1 from public.pool_removed_members where pool_id = pid and user_id = uid) then
    raise exception 'You can''t join this Pool.' using errcode = '42501';
  end if;

  -- Already here: joining again changes nothing (links live in settings).
  if exists (
    select 1 from public.pool_members
     where pool_id = pid and user_id = uid and left_at is null
  ) then
    return pid;
  end if;

  -- A former member comes back on their old row: rejoining is a new join, so
  -- they take the last column, and their kept-or-removed choice resets.
  insert into public.pool_members (pool_id, user_id, include_history)
  values (pid, uid, coalesce(p_include_history, false))
  on conflict (pool_id, user_id) do update
     set left_at = null,
         keep_on_leave = null,
         joined_at = now(),
         include_history = excluded.include_history;

  -- Joining asks nothing about lanes (2026-10-26) and places nothing:
  -- "include my earlier records" is retired with join-time matching (0033).
  perform public._set_links_0079(pid, uid, p_links);

  return pid;
end;
$function$;
revoke all on function public.join_pool(p_token text, p_links jsonb, p_include_history boolean) from public, anon, authenticated, service_role;
grant execute on function public.join_pool(p_token text, p_links jsonb, p_include_history boolean) to authenticated;
grant execute on function public.join_pool(p_token text, p_links jsonb, p_include_history boolean) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_replies_in(p_ripples uuid[])
 RETURNS TABLE(id uuid, ripple_id uuid, author_id uuid, body text, created_at timestamp with time zone, edited_at timestamp with time zone, hidden boolean, former boolean, thread_pool_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id,
         r.ripple_id,
         r.author_id,
         case when r.hidden_at is null
                or r.author_id = auth.uid()
                or r.ripple_id in (select private.my_ripples())
              then r.body end,
         r.created_at,
         r.edited_at,
         r.hidden_at is not null,
         -- responder_former: the ripple is in a pool, and the writer is a
         -- current member of none of its pools.
         exists (select 1 from public._ripple_pools(r.ripple_id))
           and not exists (
             select 1 from public._ripple_pools(r.ripple_id) p(pool_id)
               join public.pool_members m on m.pool_id = p.pool_id and m.user_id = r.author_id
              where m.left_at is null
           ),
         r.thread_pool_id
    from public.ripple_replies r
   where r.ripple_id = any(p_ripples)
     and case
       when r.thread_closed then
         auth.uid() is not null
         and (r.author_id = auth.uid() or r.ripple_id in (select private.ripples_on_my_records()))
       else
         r.ripple_id in (select private.response_ripples())
         and (
           r.author_id = auth.uid()
           or (r.ripple_id, r.author_id) in (select * from private.response_writers_0079())
         )
         and (
           -- From no pool: to its writer, the record's owner, alone (H77) —
           -- read through the two lines below, never through a pool.
           r.author_id = auth.uid()
           or r.ripple_id in (select private.ripples_on_my_records())
           or (r.thread_pool_id in (select private.my_pools())
             and (r.thread_pool_id, r.author_id) in (select * from private.visible_members_0079())
             and (r.ripple_id, r.thread_pool_id) in (select * from private.response_ripple_pools()))
         )
     end
   order by r.created_at, r.id;
$function$;
revoke all on function public.ripple_replies_in(p_ripples uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.ripple_replies_in(p_ripples uuid[]) to authenticated;
grant execute on function public.ripple_replies_in(p_ripples uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.add_quoted_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, p_quote text, p_quote_at integer, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  rid uuid;
  words text;
begin
  if not public.can_respond(p_ripple) then
    raise exception 'You can''t reply to this ripple.' using errcode = '42501';
  end if;
  -- The words must be the note's: a quote is never put in someone's mouth.
  select note into words from public.ripples where id = p_ripple;
  if p_quote is null or words is null or strpos(words, p_quote) = 0 then
    raise exception 'Those words are not in the note any more.' using errcode = '22023';
  end if;
  insert into public.ripple_replies (id, ripple_id, author_id, body, thread_pool_id, quote, quote_at)
  values (
    coalesce(p_id, gen_random_uuid()),
    p_ripple,
    uid,
    btrim(coalesce(p_body, '')),
    p_pool,
    p_quote,
    greatest(coalesce(p_quote_at, 0), 0)
  )
  returning id into rid;
  return rid;
end;
$function$;
revoke all on function public.add_quoted_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, p_quote text, p_quote_at integer, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.add_quoted_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, p_quote text, p_quote_at integer, _compat_0079 boolean) to authenticated;
grant execute on function public.add_quoted_reply(p_ripple uuid, p_body text, p_id uuid, p_pool uuid, p_quote text, p_quote_at integer, _compat_0079 boolean) to service_role;

CREATE OR REPLACE FUNCTION public.ripple_reply_quotes_in(p_ripples uuid[])
 RETURNS TABLE(id uuid, quote text, quote_at integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, r.quote, r.quote_at
    from public.ripple_replies_in(p_ripples) i
    join public.ripple_replies r on r.id = i.id
   where r.quote is not null
     and i.body is not null;
$function$;
revoke all on function public.ripple_reply_quotes_in(p_ripples uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.ripple_reply_quotes_in(p_ripples uuid[]) to authenticated;
grant execute on function public.ripple_reply_quotes_in(p_ripples uuid[]) to service_role;

CREATE OR REPLACE FUNCTION public.mark_seen(p_splashes uuid[] DEFAULT '{}'::uuid[], p_pools uuid[] DEFAULT '{}'::uuid[], p_read boolean DEFAULT true, _compat_0079 boolean DEFAULT NULL::boolean)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := public._require_uid();
  left_unread integer;
begin
  insert into public.splash_seen (user_id, splash_id, seen_at)
  select uid, s.id, now()
    from unnest(coalesce(p_splashes, '{}')) as ids(id)
    join public.splashes s on s.id = ids.id
  on conflict (user_id, splash_id) do update set seen_at = greatest(public.splash_seen.seen_at, excluded.seen_at);

  insert into public.pool_seen (user_id, pool_id, seen_at)
  select uid, m.pool_id, now()
    from unnest(coalesce(p_pools, '{}')) as ids(id)
    join public.pool_members m on m.pool_id = ids.id and m.user_id = uid and m.left_at is null
  on conflict (user_id, pool_id) do update set seen_at = greatest(public.pool_seen.seen_at, excluded.seen_at);

  if coalesce(p_read, true) then
    update private.notifications_0079
       set read_at = now()
     where recipient_id = uid
       and read_at is null
       and splash_id = any (coalesce(p_splashes, '{}'));
  end if;

  select count(*)::integer into left_unread
    from private.notifications_0079
   where recipient_id = uid and read_at is null;
  return left_unread;
end;
$function$;
revoke all on function public.mark_seen(p_splashes uuid[], p_pools uuid[], p_read boolean, _compat_0079 boolean) from public, anon, authenticated, service_role;
grant execute on function public.mark_seen(p_splashes uuid[], p_pools uuid[], p_read boolean, _compat_0079 boolean) to authenticated;
grant execute on function public.mark_seen(p_splashes uuid[], p_pools uuid[], p_read boolean, _compat_0079 boolean) to service_role;


notify pgrst, 'reload schema';
