
// to run: python -m http.server
// to open: http://localhost:8000

// -------------------------
// LAYER CONFIGURATION
// -------------------------
const layerConfigs = [
  {
    id: 'elevation',
    group: 'Physical Geography',
    visible: true,
    source: { type: 'geojson', data: 'data/GIM_elevation.geojson' },
    type: 'fill',
    style: {
      'fill-color': [
        'interpolate',
        ['linear'],
        ['get', 'Elevation'],
        -5, '#67C1BF',
        0, '#ABD29B',
        5, '#ABD29B',
        100, '#DAE49B',
        200, '#FFF9C7',
        500, '#FEE697',
        1000, '#FED27B',
        1500, '#FABE5E',
        2000, '#F8A942',
        3000, '#F29200'
      ],
      'fill-opacity': 1.0
    },
    popupFields: ['Elevation'],
    labelField: null
  },

  {
    id: 'parks',
    group: 'Physical Geography',
    visible: false,
    source: { type: 'geojson', data: 'data/GIM_Parks.geojson' },
    type: 'fill',
    style: {
      'fill-color': '#114413',
      'fill-opacity': 0.4
    },
    popupFields: ['Name'],
    labelField: 'name'
  },

  {
    id: 'river',
    group: 'Physical Geography',
    visible: false,
    source: { type: 'geojson', data: 'data/GIM_river.geojson' },
    type: 'line',
    style: {
      'line-color': '#1E88E5',
      'line-width': 2
    },
    popupFields: ['River', 'Catchment', 'Length'],
    labelField: 'name'
  },

  {
    id: 'poi',
    group: 'Locations',
    visible: false,
    source: {
      type: 'geojson',
      data: 'data/GIM_POI.geojson'
    },
    type: 'circle',
    style: {
      'circle-radius': [
        'match',
        ['get', 'Type'],
        'City', 4,
        'Village', 3,
        'Peak', 3,
        'Structure', 3,
        3
      ],
      'circle-color': [
        'match',
        ['get', 'Type'],
        'City', '#e53935',
        'Village', '#e53935',
        'Peak', '#2b2b2b',
        'Structure', '#673ab7',
        '#888888'
      ],
      'circle-stroke-width': 0.5,
      'circle-stroke-color': '#000000'
    },
    popupFields: ['name', 'Description', 'Type'],
    labelField: 'name',
    filters: {
      category: ['City', 'Village', 'Peak', 'Structure']
    }
  },

  {
    id: 'outline',
    group: 'Utensils',
    visible: false,
    source: { type: 'geojson', data: 'data/GIM_outline_box.geojson' },
    type: 'line',
    style: {
      'line-color': '#000000',
      'line-width': 2
    },
    popupFields: [],
    labelField: null
  }
];

// -------------------------
// MAP
// -------------------------
const map = new maplibregl.Map({
  container: 'map',
  style: {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256
      }
    },
    layers: [
      { id: 'osm', type: 'raster', source: 'osm' }
    ]
  },
  center: [-117.3, -50.9],
  zoom: 7
});

// -------------------------
// LOAD GEOJSON
// -------------------------
async function loadJSON(path) {
  const res = await fetch(path);

  if (!res.ok) {
    throw new Error(`Failed to load ${path}`);
  }

  return res.json();
}

// -------------------------
// TOGGLE LAYER VISIBILITY
// -------------------------
function toggleLayer(layerId, visible) {
  map.setLayoutProperty(
    layerId,
    'visibility',
    visible ? 'visible' : 'none'
  );
}

function toggleLayerAndLabels(layerId, visible) {
  toggleLayer(layerId, visible);

  const labelLayer = `${layerId.replace('-layer', '')}-labels`;

  if (map.getLayer(labelLayer)) {
    toggleLayer(labelLayer, visible);
  }
}

// -------------------------
// POI STATE
// -------------------------
const poiState = {
  activeCategories: new Set()
};

// -------------------------
// APPLY POI FILTER
// -------------------------
function applyPOIFilter() {
  const cats = Array.from(poiState.activeCategories);

  if (cats.length === 0) {
    map.setFilter('poi-layer', null);
    return;
  }

  map.setFilter('poi-layer', [
    'in',
    ['get', 'Type'],
    ['literal', cats]
  ]);
}

// -------------------------
// GROUPED LAYER MENU
// -------------------------
const menuGroups = {};
const groupControls = {};

function createGroup(groupName) {
  const menu = document.getElementById('menu');

  const wrapper = document.createElement('div');
  wrapper.style.marginTop = '10px';

  // GROUP HEADER
  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.style.gap = '6px';
  header.style.cursor = 'pointer';

  const arrow = document.createElement('span');
  arrow.innerText = '▼';

  const title = document.createElement('strong');
  title.innerText = groupName;

  header.appendChild(arrow);
  header.appendChild(title);

  // GROUP SUBMENU
  const submenu = document.createElement('div');
  submenu.style.marginLeft = '22px';

  let open = true;

  header.onclick = () => {
    open = !open;
    submenu.style.display = open ? 'block' : 'none';
    arrow.innerText = open ? '▼' : '▶';
  };

  // TOGGLE ALL/NONE
  const masterRow = document.createElement('div');

  const masterCheckbox = document.createElement('input');
  masterCheckbox.type = 'checkbox';

  const masterLabel = document.createElement('label');
  masterLabel.innerText = ' Toggle all/none';

  masterRow.appendChild(masterCheckbox);
  masterRow.appendChild(masterLabel);

  // Store controls belonging to this group
  groupControls[groupName] = [];

  // Only the group checkbox controls the child controls.
  // Individual child changes do not affect this checkbox.
  masterCheckbox.onchange = () => {
    const enabled = masterCheckbox.checked;

    groupControls[groupName].forEach(control => {
      control(enabled);
    });
  };

  submenu.appendChild(masterRow);

  wrapper.appendChild(header);
  wrapper.appendChild(submenu);

  menu.appendChild(wrapper);

  menuGroups[groupName] = submenu;
}

// -------------------------
// REGISTER GROUP CONTROL
// -------------------------
function registerGroupControl(groupName, callback) {
  groupControls[groupName].push(callback);
}

// -------------------------
// STANDARD LAYER TOGGLE
// -------------------------
function createLayerToggle(layerId, label, layerVisible, groupName) {
  const container = document.createElement('div');

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = layerVisible;

  const text = document.createElement('label');
  text.innerText = ' ' + label;

  container.appendChild(checkbox);
  container.appendChild(text);

  menuGroups[groupName].appendChild(container);

  checkbox.onchange = () => {
    toggleLayerAndLabels(layerId, checkbox.checked);
  };

  // Allow the group checkbox to control this layer.
  registerGroupControl(groupName, enabled => {
    checkbox.checked = enabled;
    toggleLayerAndLabels(layerId, enabled);
  });
}

// -------------------------
// POI FILTER MENU
// -------------------------
function createPOIFilterUI(layerConfig) {
  const wrapper = document.createElement('div');
  wrapper.style.marginTop = '4px';

  // POI HEADER
  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.alignItems = 'center';
  header.style.gap = '6px';

  const label = document.createElement('span');
  label.innerText = 'POI';

  const arrow = document.createElement('button');
  arrow.innerText = '▶';
  arrow.style.border = 'none';
  arrow.style.background = 'none';
  arrow.style.cursor = 'pointer';

  header.appendChild(label);
  header.appendChild(arrow);

  // POI SUBMENU
  const submenu = document.createElement('div');
  submenu.style.display = 'none';
  submenu.style.marginLeft = '22px';

  let open = false;

  arrow.onclick = () => {
    open = !open;
    submenu.style.display = open ? 'block' : 'none';
    arrow.innerText = open ? '▼' : '▶';
  };

  // CATEGORY CHECKBOXES
  const categoryCheckboxes = [];

  for (const cat of layerConfig.filters.category) {
    const row = document.createElement('div');

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.type = cat;
    cb.checked = true;

    poiState.activeCategories.add(cat);

    cb.onchange = () => {
      if (cb.checked) {
        poiState.activeCategories.add(cat);
      } else {
        poiState.activeCategories.delete(cat);
      }

      applyPOIFilter();

      // Show POI layer if at least one category is selected.
      const visible = poiState.activeCategories.size > 0;

      toggleLayerAndLabels(
        `${layerConfig.id}-layer`,
        visible
      );
    };

    const text = document.createElement('label');
    text.innerText = ' ' + cat;

    row.appendChild(cb);
    row.appendChild(text);

    submenu.appendChild(row);

    categoryCheckboxes.push(cb);
  }

  wrapper.appendChild(header);
  wrapper.appendChild(submenu);

  menuGroups[layerConfig.group].appendChild(wrapper);

  // Allow the group checkbox to control all POI categories together.
  registerGroupControl(layerConfig.group, enabled => {
    poiState.activeCategories.clear();

    categoryCheckboxes.forEach(cb => {
      cb.checked = enabled;

      if (enabled) {
        poiState.activeCategories.add(cb.dataset.type);
      }
    });

    applyPOIFilter();

    toggleLayerAndLabels(
      `${layerConfig.id}-layer`,
      enabled
    );
  });
}

// -------------------------
// MAP LOAD
// -------------------------
map.on('load', async () => {
  try {
    for (const layer of layerConfigs) {
      const data = await loadJSON(layer.source.data);

      map.addSource(layer.id, {
        type: 'geojson',
        data
      });

      map.addLayer({
        id: `${layer.id}-layer`,
        type: layer.type,
        source: layer.id,
        paint: layer.style,
        layout: {
          visibility: layer.visible ? 'visible' : 'none'
        }
      });

      // Create group if it does not exist.
      if (!menuGroups[layer.group]) {
        createGroup(layer.group);
      }

      // Create individual layer controls.
      if (layer.filters) {
        createPOIFilterUI(layer);
      } else {
        createLayerToggle(
          `${layer.id}-layer`,
          layer.id,
          layer.visible,
          layer.group
        );
      }

      // Add labels if configured.
      if (layer.labelField) {
        map.addLayer({
          id: `${layer.id}-labels`,
          type: 'symbol',
          source: layer.id,
          layout: {
            'text-field': ['get', layer.labelField],
            'text-size': 12,
            'text-offset': [0, 1.2],
            'text-anchor': 'top'
          },
          paint: {
            'text-color': '#000',
            'text-halo-color': '#fff',
            'text-halo-width': 1
          }
        });
      }
    }

    console.log('All layers loaded');

    // -------------------------
    // POPUPS
    // -------------------------
    map.on('click', e => {
      const features = map.queryRenderedFeatures(e.point);

      if (!features.length) return;

      const props = features[0].properties || {};

      let html = `<div style="font-family:sans-serif;font-size:12px;max-width:250px;">`;

      const layerConfig = layerConfigs.find(
        l => `${l.id}-layer` === features[0].layer.id
      );

      const fields = layerConfig?.popupFields || [];

      if (fields.length === 0) {
        html += `<i>No attributes available</i>`;
      } else {
        for (const k of fields) {
          const v = props[k];

          if (v === null || v === undefined || v === '') {
            continue;
          }

          html += `<div><b>${k}:</b> ${String(v)}</div>`;
        }
      }

      html += `</div>`;

      new maplibregl.Popup()
        .setLngLat(e.lngLat)
        .setHTML(html)
        .addTo(map);
    });

  } catch (err) {
    console.error('MAP ERROR:', err);
  }
});

// to run: python -m http.server
// to open: http://localhost:8000
