# Google Calendar Live Sync Setup

The booking API (`/api/bookings`) is ready to sync directly with a Google Calendar so:
- Any appointment booked on the website is created as a Google Calendar event.
- Any event added manually to that Google Calendar (e.g. from her phone) automatically blocks overlapping 30-minute or 1-hour slots on the website.

## Setup Steps (3 Minutes)

1. **Create a Google Cloud Service Account**:
   - Go to [Google Cloud Console](https://console.cloud.google.com/) -> **IAM & Admin** -> **Service Accounts** -> **Create Service Account**.
   - Enable the **Google Calendar API** under **APIs & Services -> Library**.
   - Open the Service Account -> **Keys** -> **Add Key -> Create new key (JSON)** and download the JSON file.

2. **Share Her Clinic Google Calendar with the Service Account**:
   - Open Google Calendar settings for the clinic calendar.
   - Under **Share with specific people or groups**, add the service account email (`...@...gserviceaccount.com`) with **Make changes to events** permission.
   - Copy the **Calendar ID** (under *Integrate calendar*, e.g. `primary` email or `...@group.calendar.google.com`).

3. **Add Environment Variables in Vercel**:
   - In Vercel Project Settings -> **Environment Variables**, add:
     - `GOOGLE_CALENDAR_ID` = `<your-calendar-id>`
     - `GOOGLE_SERVICE_ACCOUNT_JSON` = `<paste the entire JSON key file content>`
   - Redeploy (`vercel --prod`).
