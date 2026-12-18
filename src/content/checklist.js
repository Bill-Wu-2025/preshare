// the manual checklist text

export const checklist = [
  "Before you share the link",
  "1. Access: Which setting is this app on: only me, anyone with the link, or public? Pick the narrowest one that works.",
  "2. Stranger test: Open the link in a private window while signed out. Can you see anything you wouldn't post on X?",
  "3. Built files: In that window, open the developer tools and search all loaded files (Ctrl+Shift+F in Chrome or Edge) for key, token, secret, and the first characters of any key you use. Viewing the page source isn't enough, because keys sit in the bundled .js files.",
  "4. APIs: Is any API turned on for this app that it doesn't use? Turn it off.",
  "5. Secrets: Are third-party keys stored in the app's Secrets, not in the code?",
  "6. Auto-Publish: If you build on desktop, is Auto-Publish on? New apps have it on by default.",
  "7. GitHub: If you exported to GitHub, is the repo private, and is .env in .gitignore?",
  "8. Old keys: Was any key ever in a published version or a pushed commit? Revoke it and make a new one.",
  "9. After sharing: Posts on X get copied and quoted. If the app shouldn't be public, don't post the link.",
];
