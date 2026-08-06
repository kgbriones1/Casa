CASA COURT STATIC PROTOTYPE

Files:
- index.html: Event Management
- organizer.html?event=EVENT_ID: Organizer Console
- participant.html?event=EVENT_ID: Unique read-only participant view
- app.js: Shared functionality and localStorage database
- styles.css: Shared CASA branding
- casa-logo.png: Supplied CASA logo

Deploy:
Upload all five files to the root of the same Vercel project.

Important:
This is a browser-local prototype. All pages share data through localStorage when opened on the same domain and browser profile.
Different devices will not synchronize until a shared backend is added.
