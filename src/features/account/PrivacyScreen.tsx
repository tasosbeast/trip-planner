import { Link } from 'react-router'
import { CONTACT_EMAIL, CONTACT_URL } from '../../lib/contact'

/** Keep this true: when the app keeps something new or asks another service, it belongs here. */
const SERVICES: { name: string; url: string; gets: string }[] = [
  { name: 'Supabase', url: 'https://supabase.com/privacy', gets: 'Keeps accounts, trips and files, on servers in Ireland.' },
  { name: 'Cloudflare', url: 'https://www.cloudflare.com/privacypolicy/', gets: 'Delivers this site, and checks at sign-in that you are not a robot. For that it looks at your browser and how it behaves.' },
  { name: 'OpenFreeMap', url: 'https://openfreemap.org/privacy/', gets: 'Draws the map, so it sees which areas you look at.' },
  { name: 'Photon by komoot', url: 'https://photon.komoot.io/', gets: 'Finds places. It gets what you type in the search and the rough area of your trip, and the spot of a stop when you look for food nearby.' },
  { name: 'Transitous', url: 'https://transitous.org/', gets: 'Finds buses, trains and ferries between two stops, or a stop and your stay. While you use “Start the ride”, it gets where you are when you start, or when you ask for a new way. It also finds places when Photon does not answer.' },
  { name: 'FOSSGIS', url: 'https://www.fossgis.de/datenschutzerkl%C3%A4rung/', gets: 'Finds the way between two stops, or a stop and your stay, on foot, by bike or by car. While you walk with the app, it gets where you are when you start and when you leave the way.' },
  { name: 'OpenStreetMap', url: 'https://osmfoundation.org/wiki/Privacy_Policy', gets: 'Finds opening hours. It gets the name and spot of a place.' },
  { name: 'Open-Meteo', url: 'https://open-meteo.com/en/terms', gets: 'Tells the weather. It gets the area of a day, to about 10 km.' },
  { name: 'IndieAppCircle', url: 'https://www.indieappcircle.com/', gets: 'Shows its badge on the first page, so it sees that someone opened that page.' },
  { name: 'Nager.Date', url: 'https://date.nager.at/', gets: 'Lists public holidays. It gets a country and a year.' },
]

export function PrivacyScreen() {
  return (
    <main className="budget privacy">
      <header className="trips-header">
        <div>
          <Link to="/" className="button quiet">Back to the app</Link>
          <h1>Your data and privacy</h1>
          <p>Trip planner is a free app made by one person. There are no ads and no tracking, and nothing about you is sold.</p>
        </div>
      </header>

      <section>
        <h2>What is kept</h2>
        <ul>
          <li>Your name and email, and your password in a form that cannot be read back. If you come with Google, there is no password: Google gives the app your name, email and the address of your picture, which the app does not show.</li>
          <li>What you put in: trips, stops, bookings, files, costs, packing lists, days off and your country.</li>
          <li>Feedback you send, with the page you were on and the kind of device.</li>
          <li>For each sign-in, the time, internet address and browser, to keep accounts safe.</li>
        </ul>
        <p>It is used only to make the app work and to improve it.</p>
      </section>

      <section>
        <h2>Who can see it</h2>
        <ul>
          <li>The people on a trip see everything on it, and each other’s names. Days off are only yours.</li>
          <li>Anyone with a view-only link sees that trip’s stops, stays and journeys, but no costs, notes, files or people. That lasts until you turn the link off.</li>
          <li>The maker of the app runs the database and could look inside. That happens only to fix a problem or to keep the app safe.</li>
          <li>The maker also sees counts without names, such as how many people planned a trip or came back.</li>
        </ul>
        <p>Do not add passports, card numbers or anything else that would hurt you if it got out.</p>
      </section>

      <section>
        <h2>What stays on your device</h2>
        <p>
          Your sign-in, and copies of your trips and the map areas you looked at, so they open without a connection.
          Signing out removes the trips and maps. What you change in the example trip stays in that browser tab until you leave the example or close the tab. Where you are is used only while “Start walking” or “Start the ride” is open, and is never saved or shown to the people on your trip. There are no cookies for ads. Tickets and photos you let the app read are read on your device.
        </p>
      </section>

      <section>
        <h2>Services the app asks</h2>
        <p>Your browser asks these directly, so like any site they see your internet address. None of them gets your name, your email or the name of your trip from the app, except Supabase, where your account is.</p>
        <dl>
          {SERVICES.map(({ name, url, gets }) => (
            <div key={name}>
              <dt><a href={url} target="_blank" rel="noreferrer">{name}</a></dt>
              <dd>{gets}</dd>
            </div>
          ))}
        </dl>
        <p>Google is asked only when you choose “Continue with Google”, when you open a link to Google yourself, or when you paste a short Google Maps link. That last one is asked by this site and not by your browser.</p>
      </section>

      <section>
        <h2>How long</h2>
        <p>
          Until you delete it. <Link to="/account">Your account page</Link> deletes your account, the trips you made and your files right away.
          Shared costs on trips of others stay without your name, and so do the stops, bookings and notes you added there.
          Safety copies and the services’ own logs can hold older data for a while longer.
        </p>
      </section>

      <section>
        <h2>Your rights</h2>
        <p>
          You can ask for a copy of your data, or to have it corrected or deleted.{' '}
          {CONTACT_EMAIL
            ? <>Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</>
            : <>Use “Send feedback” in the app, which is private. Questions that everyone may read can go <a href={CONTACT_URL} target="_blank" rel="noreferrer">on GitHub</a>.</>}
          {' '}In the EU you can also complain to the data protection authority of your country.
        </p>
      </section>
    </main>
  )
}
