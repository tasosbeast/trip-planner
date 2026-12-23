import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { TripForm } from './TripForm'

async function fill({ name = 'Lisbon', start = '2027-05-12', end = '2027-05-15', budget = '' }) {
  const onSave = vi.fn(() => Promise.resolve())
  render(<TripForm onSave={onSave} onCancel={() => {}} />)
  if (name) await userEvent.type(screen.getByLabelText('Name'), name)
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: start } })
  fireEvent.change(screen.getByLabelText('Last day'), { target: { value: end } })
  if (budget) await userEvent.type(screen.getByLabelText(/Budget/), budget)
  await userEvent.click(screen.getByRole('button', { name: 'Create trip' }))
  return onSave
}

it('saves the trip with the budget in minor units', async () => {
  const onSave = await fill({ budget: '1200,50' })
  expect(onSave).toHaveBeenCalledWith({
    name: 'Lisbon', startDate: '2027-05-12', endDate: '2027-05-15', currency: 'EUR', budget: 120050,
  })
})

it.each([
  [{ name: '' }, 'Give the trip a name'],
  [{ end: '2027-05-11' }, 'before the first day'],
  [{ end: '2028-05-12' }, 'up to 366 days'],
  [{ budget: '1.200' }, 'plain amount'],
])('explains what to fix for %o', async (values, message) => {
  const onSave = await fill(values)
  expect(screen.getByRole('alert')).toHaveTextContent(message)
  expect(onSave).not.toHaveBeenCalled()
})

it('keeps what was typed when saving fails', async () => {
  render(<TripForm onSave={() => Promise.reject(new Error('offline'))} onCancel={() => {}} trip={{
    id: '1', name: 'Rome', startDate: '2027-01-01', endDate: '2027-01-02', currency: 'EUR', budget: null, ownerId: '1',
  }} />)
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('not saved')
  expect(screen.getByLabelText('Name')).toHaveValue('Rome')
})
