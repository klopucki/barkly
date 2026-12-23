import { vi } from 'vitest';
import { locationMapFixture, waitForMapReady } from './testing/location-map-fixtures';
import { markerWasPlacedInOrder } from './testing/location-map-assertions';

const mapState = vi.hoisted(() => ({
  handlers: {} as Record<string, (event: any) => void>,
  calls: [] as string[],
  coordinates: null as unknown,
  workerUrl: '',
}));
vi.mock('maplibre-gl', () => ({
  setWorkerUrl: (url: string) => (mapState.workerUrl = url),
  getVersion: () => '6.16.0',
  NavigationControl: class {},
  Map: class {
    addControl() {}
    resize() {}
    remove() {}
    on(name: string, callback: (event: any) => void) {
      mapState.handlers[name] = callback;
    }
  },
  Marker: class {
    remove() {
      mapState.calls.push('remove');
      return this;
    }
    setLngLat(coords: unknown) {
      mapState.calls.push('setLngLat');
      mapState.coordinates = coords;
      return this;
    }
    addTo() {
      mapState.calls.push('addTo');
      return this;
    }
  },
}));

describe('training location map', () => {
  beforeEach(() => {
    mapState.calls = [];
    mapState.handlers = {};
    mapState.workerUrl = '';
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('uses a versioned URL for the worker so browsers fetch the current script', async () => {
    await locationMapFixture();
    await waitForMapReady(() => !!mapState.handlers['click']);
    expect(mapState.workerUrl).toBe(
      new URL('assets/maplibre/maplibre-gl-worker.mjs?v=6.16.0', document.baseURI).href,
    );
  });

  it('sets coordinates before adding the first marker to the map', async () => {
    const fixture = await locationMapFixture();
    await waitForMapReady(() => !!mapState.handlers['click']);
    mapState.handlers['click']({ lngLat: { wrap: () => ({ lat: 52.23, lng: 21.01 }) } });
    markerWasPlacedInOrder(mapState.calls, mapState.coordinates, fixture.selected);
  });

  it('updates and removes the marker when the selected location changes', async () => {
    const { fixture } = await locationMapFixture();
    await waitForMapReady(() => !!mapState.handlers['click']);
    fixture.componentRef.setInput('latitude', 52.23);
    fixture.componentRef.setInput('longitude', 21.01);
    fixture.detectChanges();
    expect(mapState.coordinates).toEqual([21.01, 52.23]);
    fixture.componentRef.setInput('latitude', null);
    fixture.componentRef.setInput('longitude', null);
    fixture.detectChanges();
    expect(mapState.calls).toContain('remove');
  });
});
