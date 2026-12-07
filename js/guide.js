// All built-in help text lives here so it is easy to keep accurate.
export const EXPORT_URL = 'https://accountscenter.instagram.com/info_and_permissions/dyi/';

// The three choices that matter. Shown large right before Instagram covers the screen.
export const REMEMBER = [
  ['Customize information', '"Followers and following"', 'For unfollow recommendations also tick Likes, Comments, Story interactions and Messages'],
  ['Date range', 'All time'],
  ['Format', 'JSON'],
];

// What to tap once Instagram's export page is open.
export const REQUEST_STEPS = [
  'Tap <b>Create export</b>, choose your Instagram profile, then <b>Export to device</b>.',
  'Tap <b>Customize information</b>. Clear everything, then tick <b>Followers and following</b>. For unfollow recommendations, also tick <b>Likes</b>, <b>Comments</b>, <b>Story interactions</b> and <b>Messages</b>.',
  'Set <b>Date range</b> to <b>All time</b>. Anything shorter leaves people out.',
  'Set <b>Format</b> to <b>JSON</b>.',
  'Tap <b>Start export</b>.',
];

// Getting to the export page by hand, if the button doesn't land there.
export const FIND_TEXT = 'In Instagram: your profile, the menu (three lines), <b>Accounts Center</b>, <b>Your information and permissions</b>, then <b>Export your information</b>.';

export const STEPS_TEXT = [
  'Instagram export for Mutuals',
  '',
  'Where: Instagram profile > menu > Accounts Center > Your information and permissions > Export your information',
  '',
  '1. Create export > choose your profile > Export to device',
  '2. Customize information: clear everything, tick "Followers and following" (plus "Likes", "Comments", "Story interactions" and "Messages" for unfollow recommendations)',
  '3. Date range: All time',
  '4. Format: JSON',
  '5. Start export',
  '',
  'Instagram emails you when it is ready. Download the ZIP, save it to Files, then import it in Mutuals.',
].join('\n');

export const DOWNLOAD_STEPS = [
  'Wait for Instagram\'s email saying your export is ready. For these two lists it usually takes a few minutes.',
  'Go back to <b>Export your information</b> in Instagram and tap <b>Download</b>.',
  'Instagram asks for your password. You are typing it into Instagram, never into Mutuals.',
  'If your iPhone asks where to put the file, choose <b>Save to Files</b>. It lands in the <b>Downloads</b> folder.',
];

export const INSTALL_STEPS = [
  'Open this page in <b>Safari</b>.',
  'Tap the <b>Share</b> button (the square with an arrow).',
  'Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.',
  'Open <b>Mutuals</b> from your Home Screen and continue there.',
];

const ol = items => `<ol class="steps">${items.map(s => `<li>${s}</li>`).join('')}</ol>`;

export const TOPICS = [
  {
    id: 'export', title: 'Get your lists from Instagram',
    blurb: 'Request, download and import your export',
    html: () => `
      <p>Instagram does not let apps read your followers directly. It does let you download your own lists, and Mutuals reads that download on your phone.</p>
      <h3>Request the export</h3>
      <p>The button opens Instagram's export page and shows the three settings to remember first, because Instagram covers this screen.</p>
      <button class="btn btn-primary" data-act="export-go">Open Instagram's export page</button>
      ${ol(REQUEST_STEPS)}
      <p class="fine">Button not landing on the right page? ${FIND_TEXT} Menu names can differ slightly between Instagram versions.</p>
      <h3>Download it</h3>${ol(DOWNLOAD_STEPS)}
      <h3>Import it</h3>
      <ol class="steps"><li>In Mutuals, tap <b>Import export</b>.</li><li>Pick the ZIP from <b>Files</b>, usually in <b>Downloads</b>. You don't need to unzip it.</li><li>Check that the totals match your Instagram profile, then tap <b>Looks right</b>.</li></ol>
      <button class="btn btn-primary" data-act="import">Import export</button>`,
  },
  {
    id: 'review', title: 'Review who doesn\'t follow back',
    blurb: 'The fastest way through the list',
    html: () => `
      <p>The <b>Review</b> tab shows one account at a time, so you never lose your place.</p>
      <ol class="steps">
        <li>Tap <b>Open in Instagram</b>. The profile opens in the Instagram app.</li>
        <li>Decide there. To unfollow, tap <b>Following</b>, then <b>Unfollow</b>.</li>
        <li>Come back to Mutuals. It asks whether you unfollowed, then moves to the next account.</li>
      </ol>
      <p>Not ready to decide? Tap <b>Skip</b> and the account goes to the back of the queue. Want to keep following someone? Tap <b>Keep</b> and they leave the queue for good.</p>
      <p>You can also swipe the card: right to keep, left to skip. The buttons sit on the same sides. <b>Undo</b> reverses your last choice.</p>
      <p class="fine">Mutuals cannot press Unfollow for you. Instagram offers no official way for an app to follow or unfollow, and tools that do it anyway put accounts at risk.</p>`,
  },
  {
    id: 'keep', title: 'Keep accounts you follow on purpose',
    blurb: 'Creators, brands, friends who never follow back',
    html: () => `
      <p>Some accounts will never follow you back and that's fine. Mark them <b>Keep</b> and they stop showing up in Review and in the "to review" count.</p>
      <ol class="steps">
        <li>In <b>People</b>, swipe a row to the right, or open the account and tap <b>Keep following</b>.</li>
        <li>Optionally add a label: Friend, Creator, Business or Celebrity.</li>
        <li>Find them again any time under <b>People</b>, <b>Not following back</b>, <b>Kept</b>.</li>
      </ol>
      <h3>Account type guesses</h3>
      <p>Rows marked <b>Business?</b>, <b>Creator?</b> or <b>Fan page?</b> are guesses from words in the username, such as "shop", "art" or "daily". Use the chips above the list to show only one kind, or <b>No hint</b> for the accounts that look personal.</p>
      <p>In Review, tap the order button until it says <b>Personal-looking first</b> to see those accounts before the rest.</p>
      <p class="fine">A guess can be wrong, which is why it ends in a question mark. Instagram's export contains usernames and dates only, and Mutuals never looks accounts up online. A label you set yourself always replaces the guess.</p>`,
  },
  {
    id: 'refresh', title: 'Refresh your data',
    blurb: 'Instagram does not send live updates',
    html: () => `
      <p>Your lists are a snapshot from the day Instagram made the export. To update them, request a new export and import it.</p>
      <ol class="steps">
        <li>Request a new export in Instagram, the same way as the first time.</li>
        <li>Download the ZIP when Instagram emails you.</li>
        <li>Tap <b>Import export</b> and pick the new ZIP.</li>
      </ol>
      <p>Your kept accounts and labels stay. Accounts you marked as unfollowed are checked against the new export and confirmed.</p>
      <button class="btn btn-primary" data-act="export-go">Request a new export</button>
      <button class="btn" data-act="import">Import export</button>`,
  },
  {
    id: 'recs', title: 'Recommended unfollows',
    blurb: 'Clean out accounts you never interact with',
    html: () => `
      <p>In <b>Review</b>, switch to <b>Recommended</b>. You choose what makes an account worth unfollowing, and Mutuals lists the accounts that fit, with the reasons shown on each card.</p>
      <h3>What it goes by</h3>
      <ul class="plain">
        <li><b>Follow-back:</b> whether they follow you.</li>
        <li><b>Your interactions:</b> how many times you liked, commented on, reacted to a story of, or saved a post from each account, and when the last time was. Each card says "You interacted with this account" and the count. This comes from your own export.</li>
        <li><b>Follow date:</b> so accounts you only just followed are left alone.</li>
        <li><b>Type guess:</b> so you can leave out likely creators, businesses or fan pages.</li>
      </ul>
      <h3>Add likes and comments to your export</h3>
      <ol class="steps">
        <li>Request a new export the usual way.</li>
        <li>Under <b>Customize information</b>, tick <b>Followers and following</b>, <b>Likes</b>, <b>Comments</b>, <b>Story interactions</b> and <b>Messages</b>. <b>Saved</b> and <b>Recent searches</b> are read too if you add them.</li>
        <li>Keep <b>Date range</b> on <b>All time</b> and <b>Format</b> on <b>JSON</b>.</li>
        <li>Import the ZIP. The preferences screen then shows how much activity it found.</li>
      </ol>
      <button class="btn btn-primary" data-act="export-go">Request a new export</button>
      <h3>Unfollowing the list</h3>
      <ol class="steps">
        <li>Tap <b>Open in Instagram</b>, then <b>Following</b>, then <b>Unfollow</b>.</li>
        <li>Come back. Choose <b>Assume I unfollowed</b> in the preferences to skip the question and move straight on.</li>
        <li>Tap <b>Keep</b> on anyone you'd rather not lose. They never come back in recommendations.</li>
      </ol>
      <h3>What each category adds</h3>
      <ul class="plain">
        <li><b>Likes, Comments, Story interactions, Saved:</b> counted for the account whose post or story it was.</li>
        <li><b>Messages:</b> counted when the chat's name matches the username. Chats under a different display name can't be tied to an account, so they're missed. Only counts and dates are kept, never the text. Messages make the download much bigger because Instagram includes the photos and videos.</li>
        <li><b>Recent searches:</b> accounts you looked up.</li>
        <li><b>Close Friends and Favorites:</b> part of Followers and following. Anyone on them is never recommended.</li>
      </ul>
      <p>After importing, <b>More</b>, <b>What the last import read</b> lists the files that were used and the ones that weren't.</p>
      <p class="fine">Mutuals can't unfollow for you or in bulk; Instagram has no official way to do that. Story views and profile visits aren't in any export. Check the name before you unfollow.</p>`,
  },
  {
    id: 'history', title: 'See who unfollowed you',
    blurb: 'Needs two imports to compare',
    html: () => `
      <p>An export only lists who follows you <i>now</i>. To see who left, Mutuals compares two exports made at different times.</p>
      <ol class="steps">
        <li>Import an export today.</li>
        <li>Import a newer one later, for example in a week.</li>
        <li>Open <b>Activity</b> to see who you gained and lost in between.</li>
      </ol>
      <p class="fine">If someone changes their username, they appear once as lost and once as gained. Deleted or deactivated accounts also show as lost.</p>`,
  },
  {
    id: 'limits', title: 'What Mutuals can\'t do, and why',
    blurb: 'Limits set by Instagram',
    html: () => `
      <ul class="plain">
        <li><b>No live connection.</b> Instagram's official API only works for professional accounts and has no way to list followers or following. The personal-account API was shut down in December 2024.</li>
        <li><b>No follow or unfollow button.</b> There is no official way for an app to do either. Mutuals opens the profile so you can do it in Instagram in two taps.</li>
        <li><b>No bios or verified badges, and names only for well-known accounts.</b> The export contains usernames and dates only. The optional switch under More asks Wikidata, which lists public figures, brands and organisations but not ordinary accounts or most small creators.</li>
        <li><b>Photos only through a separate service, and slowly.</b> Instagram offers no way to load them for a personal account. The optional Profile photos switch under More uses unavatar.io, which allows about 25 lookups a day and doesn't find every account.</li>
        <li><b>No confirmed account type.</b> The export doesn't say whether an account is personal, a business or a creator. Mutuals guesses from the username and marks the guess with a question mark.</li>
        <li><b>No mutual-follower counts.</b> Other people's follower lists aren't in any official API, and reading them means logging in as you from a script. Instagram shows the count on each profile when you open it.</li>
        <li><b>No bulk unfollowing.</b> Mass actions are what get accounts restricted. One at a time, by you, is safe.</li>
      </ul>
      <p class="fine">Apps that promise these features ask for your Instagram password or session. Instagram warns against them and may restrict accounts that use them.</p>`,
  },
  {
    id: 'privacy', title: 'Your privacy',
    blurb: 'Where your data goes: nowhere',
    html: () => `
      <ul class="plain">
        <li>Mutuals never asks for your Instagram password and never logs in to Instagram.</li>
        <li>Your export is read on this device and is never uploaded.</li>
        <li>By default the app contacts nothing except its own files. If you turn on <b>Profile photos</b> under More, it asks unavatar.io for one public photo per username, about 25 a day. That service sees those usernames. Turn it off and the requests stop.</li>
        <li><b>Describe well-known accounts</b>, also off by default, asks Wikidata which usernames you follow are listed there. Wikidata sees those usernames.</li>
        <li>Your lists, kept accounts and history are stored in this app on this phone only.</li>
        <li><b>Erase all data</b> under More removes everything at once.</li>
        <li>There are no accounts, ads, analytics or trackers.</li>
      </ul>
      <p class="fine">Deleting Mutuals from your Home Screen also deletes its data. Use Back up under More if you want to keep your kept accounts and history.</p>`,
  },
];
