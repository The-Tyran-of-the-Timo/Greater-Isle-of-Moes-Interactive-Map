// -------------------------
// LAYER CONFIGURATION
// -------------------------
// To add a future layer:
// 1. Add its map configuration here.
// 2. Add a "legend" configuration describing its appearance.
// The legend is generated automatically from this configuration.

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
    labelField: null,

    legend: {
      title: 'Elevation',
      type: 'discrete',
      unit: 'm',
      stops: [
        { value: -5, label: 'tidal, 0', color: '#67C1BF' },
        { value: 0, label: '5–100', color: '#ABD29B' },
        { value: 100, label: '100–200', color: '#DAE49B' },
        { value: 200, label: '200–500', color: '#FFF9C7' },
        { value: 500, label: '500–1000', color: '#FEE697' },
        { value: 1000, label: '1000–1500', color: '#FED27B' },
        { value: 1500, label: '1500–2000', color: '#FABE5E' },
        { value: 2000, label: '2000–3000', color: '#F8A942' },
        { value: 3000, label: '> 3000', color: '#F29200' }
      ]
    }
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
    labelField: 'name',

    legend: {
      title: 'Parks',
      type: 'swatch',
      symbol: 'area',
      color: '#114413'
    }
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
    labelField: 'name',

    legend: {
      title: 'Rivers',
      type: 'line',
      color: '#1E88E5',
      width: 3
    }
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
      property: 'Type',
      category: ['City', 'Village', 'Peak', 'Structure']
    },

    legend: {
      title: 'Points of interest',
      type: 'categories',
      filterKey: 'poi',
      items: [
        {
          label: 'City',
          categories: ['City'],
          color: '#e53935',
          symbol: 'circle'
        },
        {
          label: 'Village',
          categories: ['Village'],
          color: '#e53935',
          symbol: 'circle'
        },
        {
          label: 'Peak',
          categories: ['Peak'],
          color: '#2b2b2b',
          symbol: 'circle'
        },
        {
          label: 'Structure',
          categories: ['Structure'],
          color: '#673ab7',
          symbol: 'circle'
        }
      ]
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
    labelField: null,

    legend: {
      title: 'Outline',
      type: 'line',
      color: '#000000',
      width: 2
    }
  }
];

let activeMetadataPopup = null;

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
// CATEGORY FILTER STATE
// -------------------------

// Each categorized layer gets its own Set of active categories.
// The key is configured through legend.filterKey.
const categoryStates = {};

function getCategoryState(filterKey) {
  if (!categoryStates[filterKey]) {
    categoryStates[filterKey] = new Set();
  }

  return categoryStates[filterKey];
}

// -------------------------
// SEARCH AND SELECTION STATE
// -------------------------

// Stores the GeoJSON data for searching.
const loadedGeoJSON = {};

// Keeps track of the currently selected feature.
let selectedFeature = null;

// Maximum number of search results displayed.
const MAX_SEARCH_RESULTS = 10;

// -------------------------
// LEGEND
// -------------------------

let legendPanel = null;
let legendContent = null;
let legendCollapsed = false;


// Create the floating legend panel.
function createLegend() {
  const mapContainer = map.getContainer();

  legendPanel = document.createElement('div');
  legendPanel.className = 'legend-panel';

  Object.assign(legendPanel.style, {
    position: 'absolute',
    right: '12px',
    bottom: '30px',
    zIndex: '5',
    width: '230px',
    maxWidth: 'calc(100% - 24px)',
    maxHeight: '50%',
    overflowY: 'auto',
    fontSize: '12px'
  });

  // LEGEND HEADER
  const header = document.createElement('div');

  Object.assign(header.style, {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '9px 10px',
    borderBottom: '1px solid var(--panel-border)',
    fontWeight: 'bold',
    position: 'sticky',
    top: '0',
    background: 'var(--panel-header)',
    color: 'var(--panel-title)',
    cursor: 'default'
  });

  const title = document.createElement('span');
  title.innerText = 'Legend';

  const collapseButton = document.createElement('button');
  collapseButton.type = 'button';
  collapseButton.innerText = '−';
  collapseButton.title = 'Collapse legend';
  collapseButton.setAttribute('aria-expanded', 'true');

  Object.assign(collapseButton.style, {
    border: 'none',
    background: 'none',
    fontSize: '18px',
    lineHeight: '16px',
    cursor: 'pointer',
    padding: '0 3px',
    color: '#333'
  });

  collapseButton.onclick = () => {
    legendCollapsed = !legendCollapsed;

    legendContent.style.display = legendCollapsed ? 'none' : 'block';
    collapseButton.innerText = legendCollapsed ? '+' : '−';
    collapseButton.title = legendCollapsed ? 'Expand legend' : 'Collapse legend';
    collapseButton.setAttribute(
      'aria-expanded',
      String(!legendCollapsed)
    );

    header.style.borderBottom = legendCollapsed ? 'none' : '1px solid #ddd';
  };

  header.appendChild(title);
  header.appendChild(collapseButton);

  // LEGEND CONTENT
  legendContent = document.createElement('div');

  Object.assign(legendContent.style, {
    padding: '10px',
    display: 'block'
  });

  legendPanel.appendChild(header);
  legendPanel.appendChild(legendContent);

  mapContainer.appendChild(legendPanel);
}


// Create a heading for an individual visible layer.
function createLegendHeading(title) {
  const heading = document.createElement('div');
  heading.innerText = title;

  Object.assign(heading.style, {
    fontWeight: 'bold',
    marginTop: '7px',
    marginBottom: '6px'
  });

  return heading;
}


// Create one legend entry.
// Supported types: discrete, gradient, swatch, line, circle.
function createLegendItem(item) {
  const row = document.createElement('div');

  Object.assign(row.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '9px',
    marginBottom: '6px',
    minHeight: '16px'
  });

  const symbol = document.createElement('span');

  Object.assign(symbol.style, {
    display: 'inline-block',
    flexShrink: '0'
  });

  if (item.type === 'swatch') {
    Object.assign(symbol.style, {
      width: '17px',
      height: '13px',
      background: item.color,
      opacity: item.opacity ?? 1,
      border: '1px solid rgba(0,0,0,0.35)',
      borderRadius: item.symbol === 'circle' ? '50%' : '2px'
    });

  } else if (item.type === 'line') {
    Object.assign(symbol.style, {
      width: '19px',
      height: '0',
      borderTop: `${item.width || 2}px solid ${item.color}`
    });

  } else if (item.type === 'circle') {
    Object.assign(symbol.style, {
      width: '9px',
      height: '9px',
      background: item.color,
      border: '0.5px solid #000',
      borderRadius: '50%'
    });
  }

  const label = document.createElement('span');
  label.innerText = item.label;

  row.appendChild(symbol);
  row.appendChild(label);

  return row;
}

// Create a gradient legend.
function createGradientLegend(config) {
  const wrapper = document.createElement('div');

  const gradient = document.createElement('div');

  const gradientStops = config.stops
    .map(stop => `${stop.color} ${getGradientPosition(stop.value, config.stops)}%`)
    .join(', ');

  Object.assign(gradient.style, {
    height: '13px',
    width: '100%',
    border: '1px solid rgba(0,0,0,0.25)',
    borderRadius: '2px',
    background: `linear-gradient(to right, ${gradientStops})`
  });

  const labels = document.createElement('div');

  Object.assign(labels.style, {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: '3px',
    fontSize: '10px',
    color: '#555'
  });

  const firstValue = config.stops[0].value;
  const lastValue = config.stops[config.stops.length - 1].value;

  const minLabel = document.createElement('span');
  minLabel.innerText = `${firstValue} ${config.unit || ''}`.trim();

  const maxLabel = document.createElement('span');
  maxLabel.innerText = `${lastValue} ${config.unit || ''}`.trim();

  labels.appendChild(minLabel);
  labels.appendChild(maxLabel);

  wrapper.appendChild(gradient);
  wrapper.appendChild(labels);

  return wrapper;
}


// Create a discrete legend with separate colour classes.
function createDiscreteLegend(config) {
  const wrapper = document.createElement('div');

  config.stops.forEach((stop, index) => {
    const row = document.createElement('div');

    Object.assign(row.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '9px',
      marginBottom: '5px',
      minHeight: '16px'
    });

    const symbol = document.createElement('span');

    Object.assign(symbol.style, {
      display: 'inline-block',
      width: '17px',
      height: '13px',
      flexShrink: '0',
      background: stop.color,
      border: '1px solid rgba(0,0,0,0.35)',
      borderRadius: '2px'
    });

    const label = document.createElement('span');

    // Use an explicit label if provided.
    // Otherwise, derive a range from the current and next stop.
    let rangeLabel = stop.label;

    if (!rangeLabel) {
      if (index < config.stops.length - 1) {
        rangeLabel = `${stop.value}–${config.stops[index + 1].value}`;
      } else {
        rangeLabel = `≥ ${stop.value}`;
      }
    }

    label.innerText = `${rangeLabel} ${config.unit || ''}`.trim();

    row.appendChild(symbol);
    row.appendChild(label);
    wrapper.appendChild(row);
  });

  return wrapper;
}


// Calculate the position of each gradient stop.
// This keeps the gradient proportions consistent with the map style.
function getGradientPosition(value, stops) {
  const min = stops[0].value;
  const max = stops[stops.length - 1].value;

  if (max === min) return 0;

  return ((value - min) / (max - min)) * 100;
}


// Update the legend based on currently visible map layers.
function updateLegend() {
  if (!legendContent) return;

  legendContent.innerHTML = '';

  let hasVisibleLegend = false;

  for (const layer of layerConfigs) {
    const mapLayerId = `${layer.id}-layer`;

    if (!map.getLayer(mapLayerId)) continue;

    const visibility = map.getLayoutProperty(mapLayerId, 'visibility');

    if (visibility !== 'visible') continue;
    if (!layer.legend) continue;

    const legend = layer.legend;

    // For categorized layers, show only categories currently enabled
    // for the filterKey configured on that layer's legend.
    if (legend.type === 'categories') {
      const activeCategories = getCategoryState(legend.filterKey);

      const activeItems = legend.items.filter(item =>
        item.categories.some(category =>
          activeCategories.has(category)
        )
      );

      if (activeItems.length === 0) continue;

      legendContent.appendChild(createLegendHeading(legend.title));

      for (const item of activeItems) {
        legendContent.appendChild(createLegendItem({
          type: item.symbol === 'circle' ? 'circle' : 'swatch',
          label: item.label,
          color: item.color
        }));
      }

      hasVisibleLegend = true;
      continue;
    }

    legendContent.appendChild(createLegendHeading(legend.title));

    if (legend.type === 'gradient') {
      legendContent.appendChild(createGradientLegend(legend));

    } else if (legend.type === 'discrete') {
      legendContent.appendChild(createDiscreteLegend(legend));

    } else if (legend.type === 'swatch') {
      legendContent.appendChild(createLegendItem({
        type: 'swatch',
        label: legend.label || legend.title,
        color: legend.color,
        opacity: legend.opacity,
        symbol: legend.symbol
      }));

    } else if (legend.type === 'line') {
      legendContent.appendChild(createLegendItem({
        type: 'line',
        label: legend.label || legend.title,
        color: legend.color,
        width: legend.width
      }));

    } else if (legend.type === 'circle') {
      legendContent.appendChild(createLegendItem({
        type: 'circle',
        label: legend.label || legend.title,
        color: legend.color
      }));
    }

    hasVisibleLegend = true;
  }

  if (!hasVisibleLegend) {
    const emptyMessage = document.createElement('div');
    emptyMessage.innerText = 'No visible layers with a legend.';
    emptyMessage.style.color = '#777';
    emptyMessage.style.fontStyle = 'italic';

    legendContent.appendChild(emptyMessage);
  }
}


// -------------------------
// TOGGLE LAYER VISIBILITY
// -------------------------

function toggleLayer(layerId, visible) {
  if (!map.getLayer(layerId)) return;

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

  updateLegend();
}


// -------------------------
// APPLY CATEGORY FILTER
// -------------------------

// Applies the selected categories to a categorized map layer.
// filters.property can be configured per layer; it defaults to "Type".
function applyCategoryFilter(layerConfig) {
  const filterKey = layerConfig.legend?.filterKey || layerConfig.id;
  const activeCategories = getCategoryState(filterKey);
  const categories = Array.from(activeCategories);
  const mapLayerId = `${layerConfig.id}-layer`;

  if (categories.length === 0) {
    map.setFilter(mapLayerId, null);
    return;
  }

  const propertyName = layerConfig.filters?.property || 'Type';

  map.setFilter(mapLayerId, [
    'in',
    ['get', propertyName],
    ['literal', categories]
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

  Object.assign(header.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    cursor: 'pointer'
  });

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

  groupControls[groupName] = [];

  // The group checkbox controls its children.
  // Individual child changes do not update this checkbox.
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
  if (!groupControls[groupName]) {
    groupControls[groupName] = [];
  }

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
// CATEGORY FILTER MENU
// -------------------------

// Creates a checkbox submenu for any layer with filters.category.
// Category state is stored using the layer's legend.filterKey.
function createCategoryFilterUI(layerConfig) {
  const wrapper = document.createElement('div');
  wrapper.style.marginTop = '4px';

  const filterKey = layerConfig.legend?.filterKey || layerConfig.id;
  const activeCategories = getCategoryState(filterKey);
  const mapLayerId = `${layerConfig.id}-layer`;

  // CATEGORY HEADER
  const header = document.createElement('div');

  Object.assign(header.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  });

  const label = document.createElement('span');
  label.innerText = layerConfig.menuLabel || layerConfig.id;

  const arrow = document.createElement('button');
  arrow.type = 'button';
  arrow.innerText = '▶';

  Object.assign(arrow.style, {
    border: 'none',
    background: 'none',
    cursor: 'pointer'
  });

  header.appendChild(label);
  header.appendChild(arrow);

  // CATEGORY SUBMENU
  const submenu = document.createElement('div');

  Object.assign(submenu.style, {
    display: 'none',
    marginLeft: '22px'
  });

  let open = false;

  arrow.onclick = () => {
    open = !open;
    submenu.style.display = open ? 'block' : 'none';
    arrow.innerText = open ? '▼' : '▶';
  };

  // CATEGORY CHECKBOXES
  const categoryCheckboxes = [];

  for (const category of layerConfig.filters.category) {
    const row = document.createElement('div');

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.dataset.category = category;

    // Initialize categories as active unless an initialCategories list
    // has been explicitly provided in the layer configuration.
    const initiallyActive = layerConfig.filters.initialCategories;
    const isActive = initiallyActive
      ? initiallyActive.includes(category)
      : true;

    checkbox.checked = isActive;

    if (isActive) {
      activeCategories.add(category);
    }

    checkbox.onchange = () => {
      if (checkbox.checked) {
        activeCategories.add(category);
      } else {
        activeCategories.delete(category);
      }

      applyCategoryFilter(layerConfig);

      // Keep the layer visible only while at least one category is active.
      const visible = activeCategories.size > 0;
      toggleLayerAndLabels(mapLayerId, visible);
    };

    const text = document.createElement('label');
    text.innerText = ' ' + category;

    row.appendChild(checkbox);
    row.appendChild(text);
    submenu.appendChild(row);

    categoryCheckboxes.push(checkbox);
  }

  wrapper.appendChild(header);
  wrapper.appendChild(submenu);

  menuGroups[layerConfig.group].appendChild(wrapper);

  // Allow the group checkbox to control all categories in this layer.
  registerGroupControl(layerConfig.group, enabled => {
    activeCategories.clear();

    categoryCheckboxes.forEach(checkbox => {
      checkbox.checked = enabled;

      if (enabled) {
        activeCategories.add(checkbox.dataset.category);
      }
    });

    applyCategoryFilter(layerConfig);
    toggleLayerAndLabels(mapLayerId, enabled);
  });
}

// -------------------------
// SEARCH TEXT NORMALIZATION
// -------------------------

function normalizeSearchText(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// -------------------------
// MAP SEARCH
// -------------------------

let searchInput = null;
let searchResultsContainer = null;


// Create the search bar.
function createSearchUI() {

  const menu = document.getElementById('menu');

  if (!menu) {
    console.error('Could not find the menu element.');
    return;
  }

  const searchContainer = document.createElement('div');

  Object.assign(searchContainer.style, {
    position: 'relative',
    marginBottom: '10px',
    paddingBottom: '10px',
    borderBottom: '1px solid var(--panel-border)',
    background: 'transparent'
  });


  // SEARCH INPUT
  searchInput = document.createElement('input');

  searchInput.type = 'search';
  searchInput.placeholder = 'Search map attributes...';

  Object.assign(searchInput.style, {
    width: '100%',
    boxSizing: 'border-box',
    padding: '9px 10px',
    border: '1px solid #bbb',
    borderRadius: '5px',
    fontSize: '13px'
  });


  // SEARCH RESULTS
  searchResultsContainer = document.createElement('div');

  Object.assign(searchResultsContainer.style, {
    display: 'none',
    position: 'absolute',
    top: '100%',
    left: '0',
    right: '0',
    maxHeight: '260px',
    overflowY: 'auto',
    background: '#fff',
    border: '1px solid #ccc',
    borderRadius: '5px',
    boxShadow: '0 3px 8px rgba(0,0,0,0.2)',
    zIndex: '1000'
  });

  searchContainer.appendChild(searchInput);
  searchContainer.appendChild(searchResultsContainer);

  // Insert the search bar above the layer menu.
  menu.insertBefore(searchContainer, menu.firstChild);


  // Search whenever the user types.
  searchInput.addEventListener('input', () => {
    searchMap(searchInput.value);
  });


  // Hide results when clicking elsewhere.
  document.addEventListener('click', event => {

    if (!searchContainer.contains(event.target)) {
      searchResultsContainer.style.display = 'none';
    }

  });


  // Reopen results when the input receives focus.
  searchInput.addEventListener('focus', () => {

    if (searchInput.value.trim()) {
      searchMap(searchInput.value);
    }

  });

}


// Search all attributes in all loaded GeoJSON layers.
function searchMap(query) {

  searchResultsContainer.innerHTML = '';

  const searchTerm = normalizeSearchText(query.trim());

  if (!searchTerm) {
    searchResultsContainer.style.display = 'none';
    return;
  }

  const results = [];


  // Search every configured layer.
  for (const layer of layerConfigs) {

    const geojson = loadedGeoJSON[layer.id];

    if (!geojson || !Array.isArray(geojson.features)) {
      continue;
    }


    // Search every feature in the layer.
    geojson.features.forEach((feature, featureIndex) => {

      const properties = feature.properties || {};

      let matchingAttributes = [];

      // Search every attribute.
      for (const [key, value] of Object.entries(properties)) {

        if (value === null || value === undefined) {
          continue;
        }

        const text = typeof value === 'object'
          ? JSON.stringify(value)
          : String(value);

        if (normalizeSearchText(text).includes(searchTerm)) {
          matchingAttributes.push(key);
        }

      }


      // Add matching features to the results.
      if (matchingAttributes.length > 0) {

        results.push({
          layer,
          feature,
          featureIndex,
          matchingAttributes
        });

      }

    });

  }


  // No results found.
  if (results.length === 0) {

    const noResults = document.createElement('div');

    noResults.innerText = 'No matching features found.';

    Object.assign(noResults.style, {
      padding: '10px',
      color: '#777',
      fontSize: '12px'
    });

    searchResultsContainer.appendChild(noResults);
    searchResultsContainer.style.display = 'block';

    return;
  }


  // Show the number of matches.
  const resultCount = document.createElement('div');

  resultCount.innerText =
    `${results.length} matching feature(s)`;

  Object.assign(resultCount.style, {
    padding: '8px 10px',
    fontSize: '11px',
    color: '#666',
    borderBottom: '1px solid #eee'
  });

  searchResultsContainer.appendChild(resultCount);


  // Display a maximum of 10 results.
  const displayedResults = results.slice(0, MAX_SEARCH_RESULTS);


  displayedResults.forEach(result => {

    const { layer, feature, featureIndex, matchingAttributes } = result;

    const properties = feature.properties || {};


    // Choose a useful display name.
    const preferredFields = [
      'name',
      'Name',
      'title',
      'Title',
      'River',
      'Name_en'
    ];

    let displayName = null;

    for (const field of preferredFields) {

      if (properties[field] !== undefined &&
          properties[field] !== null &&
          properties[field] !== '') {

        displayName = properties[field];
        break;

      }

    }


    // If there is no name, use the first matching attribute.
    if (!displayName) {

      const firstMatchingField = matchingAttributes[0];

      displayName = properties[firstMatchingField];

    }


    const resultButton = document.createElement('button');

    resultButton.type = 'button';

    Object.assign(resultButton.style, {
      display: 'block',
      width: '100%',
      textAlign: 'left',
      padding: '9px 10px',
      border: 'none',
      borderBottom: '1px solid #eee',
      background: '#fff',
      cursor: 'pointer'
    });


    const resultTitle = document.createElement('div');

    resultTitle.innerText = String(displayName);

    Object.assign(resultTitle.style, {
      fontWeight: 'bold',
      fontSize: '12px',
      color: '#222'
    });


    const resultDescription = document.createElement('div');

    resultDescription.innerText =
      `${layer.id} · Matched: ${matchingAttributes.join(', ')}`;

    Object.assign(resultDescription.style, {
      fontSize: '10px',
      color: '#777',
      marginTop: '3px'
    });


    resultButton.appendChild(resultTitle);
    resultButton.appendChild(resultDescription);


    // Highlight the result on hover.
    resultButton.addEventListener('mouseenter', () => {
      resultButton.style.background = '#f2f2f2';
    });

    resultButton.addEventListener('mouseleave', () => {
      resultButton.style.background = '#fff';
    });


    // Select the feature when clicked.
    resultButton.addEventListener('click', () => {

      selectSearchResult(result);

      searchResultsContainer.style.display = 'none';

    });


    searchResultsContainer.appendChild(resultButton);

  });


  if (results.length > MAX_SEARCH_RESULTS) {

    const moreResults = document.createElement('div');

    moreResults.innerText =
      `Showing first ${MAX_SEARCH_RESULTS} of ${results.length} results.`;

    Object.assign(moreResults.style, {
      padding: '8px 10px',
      fontSize: '11px',
      color: '#777'
    });

    searchResultsContainer.appendChild(moreResults);

  }


  searchResultsContainer.style.display = 'block';

}


// -------------------------
// SELECT SEARCH RESULT
// -------------------------

function selectSearchResult(result) {

  const {
    layer,
    feature,
    featureIndex
  } = result;

  const mapLayerId = `${layer.id}-layer`;


  // Make sure the layer is visible.
  toggleLayerAndLabels(mapLayerId, true);


  // If this is a categorized layer, activate the
  // category corresponding to the selected feature.
  if (layer.filters?.category) {

    const filterKey = layer.legend?.filterKey || layer.id;

    const activeCategories = getCategoryState(filterKey);

    const propertyName = layer.filters.property || 'Type';

    const category = feature.properties?.[propertyName];

    if (category !== undefined && category !== null) {

      activeCategories.add(String(category));

      applyCategoryFilter(layer);

    }

  }


  // Clear the previous selection.
  if (selectedFeature) {

    map.setFeatureState(selectedFeature, {
      selected: false
    });

  }


  // MapLibre generateId uses the feature's position
  // in the GeoJSON FeatureCollection.
  const newSelection = {
    source: layer.id,
    id: featureIndex
  };


  // Highlight the selected feature.
  map.setFeatureState(newSelection, {
    selected: true
  });

  selectedFeature = newSelection;


  // Zoom to the selected feature.
  zoomToFeature(feature);


  // Open the metadata popup.
  showSearchPopup(layer, feature);


  // Clear the search text.
  if (searchInput) {
    searchInput.value = '';
  }

}


// -------------------------
// ZOOM TO FEATURE
// -------------------------

function zoomToFeature(feature) {

  if (!feature.geometry) return;

  const coordinates = [];


  // Recursively collect all coordinate pairs.
  function collectCoordinates(value) {

    if (!Array.isArray(value)) return;

    if (
      value.length >= 2 &&
      typeof value[0] === 'number' &&
      typeof value[1] === 'number'
    ) {

      coordinates.push(value);
      return;

    }

    value.forEach(collectCoordinates);

  }


  collectCoordinates(feature.geometry.coordinates);

  if (coordinates.length === 0) return;


  const bounds = new maplibregl.LngLatBounds();

  coordinates.forEach(coord => {
    bounds.extend([coord[0], coord[1]]);
  });


  // Points need a specific zoom level.
  if (feature.geometry.type === 'Point') {

    map.flyTo({
      center: coordinates[0],
      zoom: Math.max(map.getZoom(), 12),
      speed: 1.2
    });

    return;

  }


  // Fit lines and polygons into the map view.
  map.fitBounds(bounds, {
    padding: 80,
    maxZoom: 14,
    duration: 1200
  });

}

// -------------------------
// METADATA CARD
// -------------------------

function buildMetadataCardHTML(layer, properties) {

  const fields = layer.popupFields || [];

  const preferredTitleFields = [
    'name',
    'Name',
    'title',
    'Title',
    'River',
    'Name_en'
  ];

  let title = null;
  let titleField = null;

  for (const field of preferredTitleFields) {
    if (
      properties[field] !== undefined &&
      properties[field] !== null &&
      properties[field] !== ''
    ) {
      title = properties[field];
      titleField = field;
      break;
    }
  }

  if (!title) {
    title = layer.menuLabel || layer.id;
  }

  let rowsHTML = '';

  for (const key of fields) {

    const value = properties[key];

    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {
      continue;
    }

    if (key === titleField) {
      continue;
    }

    rowsHTML += `
      <div style="
        display:flex;
        justify-content:space-between;
        gap:10px;
        padding:4px 0;
        border-bottom:1px solid #eeeeee;
      ">
        <span style="
          color:#777;
          flex:0 0 40%;
          font-size:11px;
        ">
          ${escapeHTML(key)}
        </span>

        <span style="
          color:#222;
          flex:1;
          text-align:right;
          font-size:11px;
          font-weight:500;
          overflow-wrap:anywhere;
        ">
          ${escapeHTML(String(value))}
        </span>
      </div>
    `;
  }

  if (!rowsHTML) {
    rowsHTML = `
      <div style="
        padding:5px 0;
        color:#888;
        font-size:11px;
        font-style:italic;
      ">
        No additional attributes available.
      </div>
    `;
  }

  return `
    <div style="
      font-family:sans-serif;
      width:100%;
      max-width:100%;
      color:#222;
    ">

      <div style="
        padding:7px 10px;
        background:#eaf1f5;
        border-bottom:1px solid #dce5eb;
      ">

        <div style="
          font-size:9px;
          font-weight:600;
          letter-spacing:0.7px;
          text-transform:uppercase;
          color:#627989;
          margin-bottom:2px;
        ">
          ${escapeHTML(layer.menuLabel || layer.id)}
        </div>

        <div style="
          font-size:14px;
          font-weight:700;
          line-height:1.2;
          color:#18384d;
          overflow-wrap:anywhere;
        ">
          ${escapeHTML(String(title))}
        </div>

      </div>

      <div style="
        padding:3px 10px 5px 10px;
      ">
        ${rowsHTML}
      </div>

    </div>
  `;
}

// -------------------------
// SEARCH RESULT POPUP
// -------------------------

function showSearchPopup(layer, feature) {

  const properties = feature.properties || {};

  // Remove the previous popup.
  if (activeMetadataPopup) {
    activeMetadataPopup.remove();
  }

  // Create the new popup.
  activeMetadataPopup = new maplibregl.Popup({
    closeButton: true,
    closeOnClick: false,
    className: 'metadata-popup',
    maxWidth: 'none'
  })
    .setLngLat(map.getCenter())
    .setHTML(buildMetadataCardHTML(layer, properties))
    .addTo(map);
}

// Escape attribute values before inserting them into popup HTML.
function escapeHTML(value) {

  return value.replace(/[&<>"']/g, character => {

    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };

    return entities[character];

  });

}

// -------------------------
// MAP LOAD
// -------------------------

map.on('load', async () => {
  try {

    // Create the floating legend.
    createLegend();

    // Create the map search bar.
    createSearchUI();

    for (const layer of layerConfigs) {
      const data = await loadJSON(layer.source.data);

      // Store the data so the search function can access it.
      loadedGeoJSON[layer.id] = data;

      map.addSource(layer.id, {
        type: 'geojson',
        data,
        generateId: true
      });

      const paint = { ...layer.style };

      if (layer.type === 'fill') {
        paint['fill-color'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          '#ffeb3b',
          layer.style['fill-color']
        ];

        paint['fill-opacity'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          0.5,
          layer.style['fill-opacity'] ?? 1
        ];

        // Only draw an outline around the selected polygon.
        paint['fill-outline-color'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          '#ff6d00',
          'rgba(0,0,0,0)'
        ];
      }

      if (layer.type === 'line') {
        paint['line-color'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          '#ffeb3b',
          layer.style['line-color']
        ];

        paint['line-width'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          5,
          layer.style['line-width'] ?? 2
        ];
      }

      if (layer.type === 'circle') {
        paint['circle-color'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          '#ffeb3b',
          layer.style['circle-color']
        ];

        paint['circle-radius'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          4,
          layer.style['circle-radius']
        ];

        paint['circle-stroke-width'] = [
          'case',
          ['boolean', ['feature-state', 'selected'], false],
          2,
          layer.style['circle-stroke-width'] ?? 0.5
        ];
      }

      map.addLayer({
        id: `${layer.id}-layer`,
        type: layer.type,
        source: layer.id,
        paint: paint,
        layout: {
          visibility: layer.visible ? 'visible' : 'none'
        }
      });

      // Create group if it does not exist.
      if (!menuGroups[layer.group]) {
        createGroup(layer.group);
      }

      // Create individual layer controls.
      if (layer.filters?.category) {
        createCategoryFilterUI(layer);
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
            'text-anchor': 'top',
            'visibility': layer.visible ? 'visible' : 'none'
          },
          paint: {
            'text-color': '#000',
            'text-halo-color': '#fff',
            'text-halo-width': 1
          }
        });
      }
    }

    // Apply initial filters for every categorized layer.
    for (const layer of layerConfigs) {
      if (layer.filters?.category) {
        applyCategoryFilter(layer);
      }
    }

    // Draw the initial legend.
    updateLegend();

    // -------------------------
    // MAP CURSOR
    // -------------------------

    // Get the IDs of all configured map layers.
    const interactiveLayerIds = layerConfigs
      .map(layer => `${layer.id}-layer`)
      .filter(id => map.getLayer(id));

    // Show a crosshair when hovering over a map feature.
    map.on('mousemove', e => {
      const features = map.queryRenderedFeatures(e.point, {
        layers: interactiveLayerIds
      });

      map.getCanvas().style.cursor =
        features.length > 0 ? 'crosshair' : 'default';
    });

    // Restore the normal cursor when leaving the map.
    map.on('mouseleave', () => {
      map.getCanvas().style.cursor = 'default';
    });

    console.log('All layers loaded');

    // -------------------------
    // POPUPS
    // -------------------------
    map.on('click', e => {

      // Find the topmost clicked feature belonging to one of our layers.
      const features = map.queryRenderedFeatures(e.point);

      const feature = features.find(f =>
        layerConfigs.some(layer =>
          `${layer.id}-layer` === f.layer.id
        )
      );

      // If the user clicks empty space, clear the selection.
      // If the user clicks empty space, clear the selection and popup.
      if (!feature) {

        if (selectedFeature) {
          map.setFeatureState(selectedFeature, {
            selected: false
          });

          selectedFeature = null;
        }

        if (activeMetadataPopup) {
          activeMetadataPopup.remove();
          activeMetadataPopup = null;
        }

        return;
      }

      // Clear the previous selection.
      if (selectedFeature) {
        map.setFeatureState(selectedFeature, {
          selected: false
        });
      }

      // Identify the newly selected feature.
      const newSelection = {
        source: feature.source,
        id: feature.id
      };

      // Highlight the newly selected feature.
      map.setFeatureState(newSelection, {
        selected: true
      });

      selectedFeature = newSelection;

      // Retrieve the layer configuration.
      const layerConfig = layerConfigs.find(
        layer => `${layer.id}-layer` === feature.layer.id
      );

      const props = feature.properties || {};
      const fields = layerConfig?.popupFields || [];

      // Build the metadata card.
      const html = buildMetadataCardHTML(
        layerConfig || { id: feature.layer.id },
        props
      );

// Remove the previous popup.
if (activeMetadataPopup) {
  activeMetadataPopup.remove();
}

      // Display the new popup.
      activeMetadataPopup = new maplibregl.Popup({
        closeButton: true,
        closeOnClick: false,
        className: 'metadata-popup',
        maxWidth: 'none'
      })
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