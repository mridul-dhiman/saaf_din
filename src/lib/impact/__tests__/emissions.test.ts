import { describe, it, expect } from 'vitest';
import { calcTravelCo2Kg, calcTravelCo2SavedKg } from '../emissions';
import { EMISSION_FACTORS } from '../constants';

describe('Travel CO2 emissions', () => {
  // Test 5: Car to metro over 18 km returns the expected kg from the table
  it('5. Car to metro over 18 km returns the expected kg from the table', () => {
    // Distance = 18 km
    // Baseline: car_petrol (EF = 170 g/pkm) -> 18 * 170 / 1000 = 3.06 kg
    // Alternative: metro (EF = 30 g/pkm) -> 18 * 30 / 1000 = 0.54 kg
    // Saved: 3.06 - 0.54 = 2.52 kg -> formatted to one decimal: 2.5 kg
    expect(EMISSION_FACTORS.car_petrol).toBe(170);
    expect(EMISSION_FACTORS.metro).toBe(30);

    const carKg = calcTravelCo2Kg('car_petrol', 18);
    expect(carKg).toBeCloseTo(3.06, 5);

    const metroKg = calcTravelCo2Kg('metro', 18);
    expect(metroKg).toBeCloseTo(0.54, 5);

    const savedKg = calcTravelCo2SavedKg('car_petrol', 'metro', 18);
    expect(savedKg).toBe(2.5);
  });

  // Test 6: Time-shift actions return co2SavedKg: null
  it('6. Time-shift actions return co2SavedKg: null', () => {
    // If modes are identical, saved CO2 should be null
    const saved = calcTravelCo2SavedKg('car_petrol', 'car_petrol', 18);
    expect(saved).toBeNull();

    const metroShift = calcTravelCo2SavedKg('metro', 'metro', 12);
    expect(metroShift).toBeNull();
  });
});
