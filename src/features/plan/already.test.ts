import { describe, expect, it } from 'vitest'
import { alreadyText } from './already'
import { newItem } from './planOps'

const days = ['Wednesday 12 May', 'Thursday 13 May', 'Friday 14 May']
const tower = { lat: 38.6916, lng: -9.216 }
const near = (metres: number) => ({ lat: tower.lat + metres / 111_195, lng: tower.lng })
const stop = (title: string, dayIndex: number | null, coords: typeof tower | null = tower) => newItem({ title, dayIndex, coords })

describe('alreadyText', () => {
  it('says on which day a place already is, or that it is in Ideas', () => {
    expect(alreadyText({ name: 'Belém Tower', coords: tower }, [stop('Belem tower', 1)], days)).toBe('Already on Thursday 13 May')
    expect(alreadyText({ name: 'Belém Tower', coords: tower }, [stop('Belém Tower', null)], days)).toBe('Already in Ideas')
    expect(alreadyText({ name: 'Belém Tower', coords: tower }, [stop('Belém Tower', 2), stop('Belém Tower', 0), stop('Belém Tower', null)], days)).toBe('Already on Wednesday 12 May and Friday 14 May and in Ideas')
    expect(alreadyText({ name: 'Belém Tower', coords: tower }, [0, 1, 2].map((d) => stop('Belém Tower', d)), days)).toBe('Already on 3 days')
  })

  it('knows a place by another name, and says that name', () => {
    expect(alreadyText({ name: 'Tower of Belém', coords: near(20) }, [stop('Belém Tower', 1)], days)).toBe('Already on Thursday 13 May, as Belém Tower')
    expect(alreadyText({ name: 'Torre de Belém', coords: near(20) }, [stop('Belém Tower', 1)], days)).toBe('Already on Thursday 13 May, as Belém Tower')
  })

  it('keeps places apart that only share a name or a spot', () => {
    expect(alreadyText({ name: 'Starbucks', coords: near(600) }, [stop('Starbucks', 1)], days)).toBeNull()
    expect(alreadyText({ name: 'Café Belém', coords: near(120) }, [stop('Belém Tower', 1)], days)).toBeNull()
    expect(alreadyText({ name: 'Ice cream', coords: tower }, [stop('Belém Tower', 1)], days)).toBeNull()
    expect(alreadyText({ name: 'Belém Tower', coords: tower }, [stop('Belém Tower', 1, null)], days)).toBeNull()
  })

  it('compares names in other scripts', () => {
    expect(alreadyText({ name: 'Ακρόπολη', coords: tower }, [stop('ΑΚΡΟΠΟΛΗ', 0)], days)).toBe('Already on Wednesday 12 May')
  })
})
