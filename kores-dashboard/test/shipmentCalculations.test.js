import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateKPIs } from '../src/utils/shipmentCalculations.js';

test('delivered shipments are excluded from the current overdue KPI', () => {
  const kpis = calculateKPIs([
    { status: 'delivered', isOver65Days: true, isExcluded: false },
    { status: 'inTransit', isOver65Days: true, isExcluded: false },
    { status: 'preShipment', isOver65Days: true, isExcluded: false },
    { status: 'delivered', isOver65Days: true, isExcluded: true },
  ]);
  assert.equal(kpis.over65DaysCount, 2);
});
