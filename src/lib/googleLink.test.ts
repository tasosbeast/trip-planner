import { expect, it } from 'vitest'
import { distanceKm } from './geo'
import { cellCentre, findGoogleLink, readGoogleLink } from './googleLink'

const place = (link: string) => {
  const read = readGoogleLink(link)
  if (read.kind !== 'place') throw new Error(`Not a place: ${read.kind}`)
  return read.place
}

it('reads the name and the exact position from a link of the website', () => {
  expect(place("https://www.google.com/maps/place/The+British+Library/@51.5300013,-0.1288293,18z/data=!3m2!4b1!5s0x48761b3b665fb4d1:0x4916396983d5ee51!4m6!3m5!1s0x48761b3b70171395:0x18905479de0fdb25!8m2!3d51.5299717!4d-0.1276759!16zL20vMDFibWo?entry=tts"))
    .toMatchObject({ name: 'The British Library', address: '', at: { lat: 51.5299717, lng: -0.1276759 } })
  expect(place('https://www.google.es/maps/place/C.+Marqu%C3%A9s+de+Larios,+M%C3%A1laga,+Spain/@36.7,-4.4,17z/data=!8m2!3d36.7194687!4d-4.421575'))
    .toMatchObject({ name: 'C. Marqués de Larios', address: 'Málaga, Spain' })
})

it('reads the name, the address and the area from a link of a phone, which has no position', () => {
  const read = place('https://maps.google.com?q=Restaurant+Betawi,+Carrer+de+Montsi%C3%B3,+6,+08002+Barcelona&ftid=0x12a4a2f74cbc7983:0xbdda6f3b909c243b&entry=gps')
  expect(read).toMatchObject({ name: 'Restaurant Betawi', address: 'Carrer de Montsió, 6, 08002 Barcelona', at: null })
  expect(distanceKm(read.around ?? { lat: 0, lng: 0 }, { lat: 41.3857, lng: 2.1735 })).toBeLessThan(1)
  expect(place('https://www.google.com/maps/place/8FMM%2BHX8+Bulaga+City+Church,+Buloba/data=!4m2!3m1!1s0x177da50962896e09:0xa92ff4cfb80975c8!18m1!1e1'))
    .toMatchObject({ name: 'Bulaga City Church', address: 'Buloba', at: null })
})

it('keeps a street together with its number', () => {
  expect(place('https://maps.google.com?q=Viale+Regina+Elena,+295,+00161+Roma+RM'))
    .toMatchObject({ name: 'Viale Regina Elena 295', address: 'Viale Regina Elena, 295, 00161 Roma RM', around: null })
  expect(place('https://maps.google.com?q=Tech+House,+1,+Lake+Road,+Chittorgarh')).toMatchObject({ name: 'Tech House', address: '1, Lake Road, Chittorgarh' })
})

it('reads a pin, which has only a position', () => {
  const pinned = { name: 'Pinned place', address: '', at: { lat: 19.2652312, lng: -98.9028921 } }
  expect(place('https://maps.google.com?q=19.2652312,-98.9028921&entry=gps')).toMatchObject(pinned)
  expect(place('https://www.google.com/maps/place/19.2652312,-98.9028921/data=!4m6!3m5!1s0!7e2!8m2!3d19.2652312!4d-98.9028921')).toMatchObject(pinned)
  expect(place(`https://www.google.com/maps/place/${encodeURIComponent(`19°15'54.8"N 98°54'10.4"W`)}/@19.2,-98.9,17z/data=!3d19.2652312!4d-98.9028921`)).toMatchObject(pinned)
})

it('reads the links Google documents for a search', () => {
  expect(place('https://www.google.com/maps/search/?api=1&query=Acropolis+Museum')).toMatchObject({ name: 'Acropolis Museum', at: null, around: null })
})

it('tells short links, directions and the rest apart', () => {
  expect(readGoogleLink('https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7?g_st=ic')).toEqual({ kind: 'short', path: 'uMZJZxdWNGg1Ci7f7' })
  expect(readGoogleLink('https://goo.gl/maps/uMZJZxdWNGg1Ci7f7')).toEqual({ kind: 'short', path: 'maps/uMZJZxdWNGg1Ci7f7' })
  expect(readGoogleLink('https://www.google.com/maps/dir/Athens/Patras/@38,22,9z')).toEqual({ kind: 'directions' })
  expect(readGoogleLink('https://www.google.com/maps/contrib/1174?utm_source=mstt_0')).toEqual({ kind: 'unknown' })
  expect(readGoogleLink('https://www.google.com/maps/place/%E0%A4%A/')).toEqual({ kind: 'unknown' })
})

it('finds the link inside shared text, and leaves everything else alone', () => {
  expect(findGoogleLink('Rakeru Shinjuku https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7')).toBe('https://maps.app.goo.gl/uMZJZxdWNGg1Ci7f7')
  for (const text of ['Google Maps', 'https://www.google.com/search?q=maps', 'https://google.com.evil.example/maps/place/X', 'https://example.com/maps']) {
    expect(findGoogleLink(text)).toBeNull()
  }
})

it('knows that a number without a cell is no position', () => {
  expect(cellCentre('0x0')).toBeNull()
})
