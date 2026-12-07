"""Builds realistic Instagram exports (2026 shapes) plus a ground-truth file."""
import json, random, sys, zipfile, os, io
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
random.seed(7)
W = ['luna','max','art','horror','ink','pixel','sk8','nova','the','real','its','mr','ms','dark','void','neon','film','photo','daily','dev','ghost','moth','rust','echo','sol','kai','zoe','ivy','ash','sam']
def name(i):
    a, b = random.choice(W), random.choice(W)
    sep = random.choice(['', '.', '_', '__'])
    return (f"{a}{sep}{b}{random.choice(['', str(i), '_' + str(i % 97), '.' + str(i)])}")[:30].strip('.')
def uniq(n, taken):
    s = set()
    i = 0
    while len(s) < n:
        i += 1
        u = name(i)
        if u not in taken and u not in s and not u.endswith('.'): s.add(u)
    return list(s)
NOW = 1796342400  # 2026-12-01
def ts(maxage_days=1500): return NOW - random.randint(0, maxage_days * 86400)
def followers_json(us):  # bare array, username in value
    return [{"title": "", "media_list_data": [], "string_list_data": [{"href": f"https://www.instagram.com/{u}", "value": u, "timestamp": t}]} for u, t in us]
def following_json(us):  # wrapper, username in title, /_u/ href, no value
    return {"relationships_following": [{"title": u, "string_list_data": [{"href": f"https://www.instagram.com/_u/{u}", "timestamp": t}]} for u, t in us]}
def old_following_json(us):  # pre-2026 shape
    return {"relationships_following": [{"title": "", "media_list_data": [], "string_list_data": [{"href": f"https://www.instagram.com/{u}", "value": u, "timestamp": t}]} for u, t in us]}
def label_values(us, key):
    return {key: [{"timestamp": t, "media": [], "label_values": [{"label": "URL", "value": f"https://www.instagram.com/{u}", "href": f"https://www.instagram.com/{u}"}, {"label": "Username", "value": u}]} for u, t in us]}
def html(us, title):
    rows = ''.join(f'<div class="pam _3-95 _2ph- _a6-g uiBoxWhite noborder"><div class="_a6-p"><div><div><a target="_blank" href="https://www.instagram.com/{u}">{u}</a></div><div>Aug 01, 2026 3:06 pm</div></div></div></div>' for u, t in us)
    return f'<html><head><title>{title}</title></head><body><a href="https://www.instagram.com/accounts/login">x</a><main>{rows}</main></body></html>'
def build(n_mutual, n_notback, n_fans, tag, split=0, shape='new', fmt='json', extra=True, big_noise=False, with_act=False):
    taken = set()
    mutual = uniq(n_mutual, taken); taken |= set(mutual)
    notback = uniq(n_notback, taken); taken |= set(notback)
    fans = uniq(n_fans, taken); taken |= set(fans)
    following = [(u, ts()) for u in mutual + notback]; random.shuffle(following)
    followers = [(u, ts()) for u in mutual + fans]; random.shuffle(followers)
    pending = [(u, ts(60)) for u in uniq(3, taken)]
    unf = [(u, ts(30)) for u in uniq(4, taken | {p[0] for p in pending})]
    base = f"instagram-testuser-2026-12-01-abc123/connections/followers_and_following/" if tag != 'flat' else "connections/followers_and_following/"
    files = {}
    if fmt == 'json':
        if split:
            for i in range(0, len(followers), split): files[f"{base}followers_{i // split + 1}.json"] = json.dumps(followers_json(followers[i:i + split]))
        else: files[f"{base}followers_1.json"] = json.dumps(followers_json(followers))
        files[f"{base}following.json"] = json.dumps((following_json if shape == 'new' else old_following_json)(following))
        if extra:
            files[f"{base}pending_follow_requests.json"] = json.dumps(label_values(pending, "relationships_follow_requests_sent"))
            files[f"{base}recently_unfollowed_profiles.json"] = json.dumps({"relationships_unfollowed_users": [{"title": u, "string_list_data": [{"href": f"https://www.instagram.com/_u/{u}", "timestamp": t}]} for u, t in unf]})
            files[f"{base}following_hashtags.json"] = json.dumps({"relationships_following_hashtags": [{"title": "", "string_list_data": [{"href": "https://www.instagram.com/explore/tags/horrorart", "value": "horrorart", "timestamp": NOW}]}]})
            files[f"{base}close_friends.json"] = json.dumps({"relationships_close_friends": [{"title": "", "string_list_data": [{"href": "https://www.instagram.com/someone_close", "value": "someone_close", "timestamp": NOW}]}]})
            files[f"{base}blocked_profiles.json"] = json.dumps({"relationships_blocked_users": [{"title": "blocked_guy", "string_list_data": [{"href": "https://www.instagram.com/blocked_guy", "timestamp": NOW}]}]})
    else:
        files[f"{base}followers_1.html"] = html(followers, 'Followers'); files[f"{base}following.html"] = html(following, 'Following')
    act = {}; close_real = []
    if with_act:
        root = base.replace('connections/followers_and_following/', '') + 'your_instagram_activity/'
        def bump(u, i, t):
            a = act.setdefault(u, [0, 0, 0, 0, 0, 0, 0]); a[i] += 1; a[4] = max(a[4], t)
        likes = []
        def like(u, t, known=True):
            likes.append({"title": u, "string_list_data": [{"href": "https://www.instagram.com/p/C" + str(len(likes)) + "/", "value": "\ud83d\udc4d", "timestamp": t}]})
            if known: bump(u, 0, t)
        for u in mutual[:50]:
            for k in range(3): like(u, NOW - random.randint(1, 40) * 86400)
        for u in notback[20:40]:
            for k in range(2): like(u, NOW - random.randint(700, 900) * 86400)       # liked long ago
        for u in notback[40:50]: like(u, NOW - random.randint(5, 50) * 86400)          # liked recently
        for k in range(30): like("stranger_" + str(k), NOW - k * 86400, known=False)   # not someone you follow
        likes.append({"string_list_data": [{"href": "https://www.instagram.com/p/untitled/", "timestamp": NOW}]})
        files[root + "likes/liked_posts.json"] = json.dumps({"likes_media_likes": likes})
        comments = []
        for u in notback[45:55]:
            t = NOW - random.randint(10, 90) * 86400; bump(u, 1, t)
            comments.append({"media_list_data": [], "string_map_data": {"Comment": {"value": "love this"}, "Media Owner": {"value": u}, "Time": {"timestamp": t}}})
        files[root + "comments/post_comments_1.json"] = json.dumps(comments)
        reels = []
        for u in notback[60:62]:
            t = NOW - random.randint(200, 220) * 86400; bump(u, 1, t)
            reels.append({"timestamp": t, "label_values": [{"label": "Comment", "value": "wow"}, {"label": "Media owner", "value": u}]})
        files[root + "comments/reels_comments.json"] = json.dumps({"comments_reels_comments": reels})
        st = []
        for u in notback[55:58]:
            t = NOW - random.randint(230, 250) * 86400; bump(u, 2, t)
            st.append({"title": u, "string_list_data": [{"timestamp": t}]})
        files[root + "story_interactions/story_likes.json"] = json.dumps({"story_activities_story_likes": st})
        sv = []
        for u in notback[58:60]:
            t = NOW - random.randint(140, 160) * 86400; bump(u, 3, t)
            sv.append({"title": u, "string_map_data": {"Saved on": {"href": "https://www.instagram.com/p/s/", "timestamp": t}}})
        files[root + "saved/saved_posts.json"] = json.dumps({"saved_saved_media": sv})
        top = root.replace('your_instagram_activity/', '')
        files[top + "messages/inbox/someone_123/message_1.json"] = json.dumps({"participants": [{"name": "Someone"}], "messages": [{"sender_name": "Someone", "timestamp_ms": 1, "content": "private"}]})
        import re as _re
        plain = lambda u: _re.sub(r'[^a-z0-9]', '', u)
        allnames = mutual + notback + fans
        seen = {}
        for u in allnames: seen[plain(u)] = seen.get(plain(u), 0) + 1
        uniq_nb = [u for u in notback[62:110] if seen[plain(u)] == 1 and u not in act]
        def thread(folder, people, n, days, part=1):
            msgs = [{"sender_name": people[k % len(people)], "timestamp_ms": (NOW - days * 86400 - k * 60) * 1000, "content": "secret text " + str(k)} for k in range(n)]
            files[root + f"messages/inbox/{folder}/message_{part}.json"] = json.dumps({"participants": [{"name": x} for x in people], "messages": msgs, "title": people[0], "is_still_participant": True, "thread_path": "inbox/" + folder})
            return NOW - days * 86400
        chatted = uniq_nb[:4]
        for j, u in enumerate(chatted):
            t = thread(plain(u) + "_10000" + str(j), [u, "Me"], 12, 3 + j)
            for k in range(12): bump(u, 5, t)
        t = thread(plain(chatted[0]) + "_100000", [chatted[0], "Me"], 5, 20, part=2)   # a long chat split over two files
        for k in range(5): bump(chatted[0], 5, t)
        thread("jakemiller_999", ["Jake Miller", "Me"], 30, 2)                             # chat under a display name: cannot be matched
        thread(plain(uniq_nb[5]) + "_777", [uniq_nb[5], "Me", "Third Person"], 9, 1)       # group chat: ignored
        files[root + f"messages/inbox/{plain(chatted[0])}_100000/photos/1.jpg"] = os.urandom(2000)
        files[top + "messages/message_requests/stranger_5/message_1.json"] = json.dumps({"participants": [{"name": "x"}], "messages": []})
        searched = uniq_nb[6:8]
        sr = []
        for u in searched:
            t = NOW - random.randint(1, 20) * 86400; bump(u, 6, t)
            sr.append({"title": "", "media_list_data": [], "string_map_data": {"Search": {"value": u}, "Time": {"timestamp": t}}})
        sr.append({"title": "", "string_map_data": {"Search": {"value": "not a username at all"}, "Time": {"timestamp": NOW}}})
        files[top + "logged_information/recent_searches/account_searches.json"] = json.dumps({"searches_user": sr})
        files[top + "logged_information/recent_searches/word_or_phrase_searches.json"] = json.dumps({"searches_keyword": [{"title": "", "string_map_data": {"Search": {"value": chatted[1]}, "Time": {"timestamp": NOW}}}]})
        files[root + "other_activity/time_spent_on_instagram.json"] = json.dumps({"x": 1})
        files[root + "other_activity/surveys.json"] = json.dumps({"x": 2})
        close_real = [uniq_nb[9]]
        cf = json.loads(files[base + "close_friends.json"]); cf["relationships_close_friends"].append({"title": "", "string_list_data": [{"href": "https://www.instagram.com/" + close_real[0], "value": close_real[0], "timestamp": NOW}]})
        files[base + "close_friends.json"] = json.dumps(cf)
    files[base.replace('connections/followers_and_following/', '') + "personal_information/personal_information/personal_information.json"] = json.dumps({"profile_user": [{"string_map_data": {"Username": {"value": "testuser"}}}]})
    if big_noise: files["media/posts/202601/huge.bin"] = os.urandom(3_000_000)
    with zipfile.ZipFile(f"{out}/{tag}.zip", 'w', zipfile.ZIP_DEFLATED) as z:
        for k, v in files.items(): z.writestr(k, v)
    truth = dict(followers=sorted(u for u, _ in followers), following=sorted(u for u, _ in following), mutual=sorted(mutual), notback=sorted(notback), fans=sorted(fans), pending=sorted(u for u, _ in pending), unfollowed=sorted(u for u, _ in unf),
                 times={u: t for u, t in following}, ftimes={u: t for u, t in followers}, act=act, close=close_real)
    json.dump(truth, open(f"{out}/{tag}.truth.json", 'w'))
    return files, truth, base
files, truth, base = build(640, 137, 212, 'typical', big_noise=True, with_act=True)
# loose files for the "picked the two JSON files" path
open(f"{out}/followers_1.json", 'w').write(files[base + 'followers_1.json']); open(f"{out}/following.json", 'w').write(files[base + 'following.json'])
build(21000, 9000, 14000, 'large', split=10000)
build(300, 60, 90, 'oldshape', shape='old', extra=False)
build(300, 60, 90, 'htmlfmt', fmt='html')
# second export for the same account: some changes vs 'typical'
t = truth
followers = [(u, t['ftimes'][u]) for u in t['followers']][5:] + [(f"new.follower_{i}", NOW + 3600 * (1 + i)) for i in range(7)]
following = [(u, t['times'][u]) for u in t['following'] if u not in t['notback'][:10]] + [("brand.new_follow", NOW + 3600 * 5)]
b = "instagram-testuser-2026-12-12-def456/connections/followers_and_following/"
with zipfile.ZipFile(f"{out}/second.zip", 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr(b + 'followers_1.json', json.dumps(followers_json(followers))); z.writestr(b + 'following.json', json.dumps(following_json(following)))
json.dump(dict(lost=sorted(t['followers'][:5]), gained=sorted(f"new.follower_{i}" for i in range(7)), unfollowed=sorted(t['notback'][:10]), followed=["brand.new_follow"]), open(f"{out}/second.truth.json", 'w'))
# broken inputs
with zipfile.ZipFile(f"{out}/nolists.zip", 'w') as z: z.writestr("instagram-x/media/posts/a.json", "{}")
open(f"{out}/notazip.zip", 'wb').write(b'hello this is not a zip')
print('made', os.listdir(out))
