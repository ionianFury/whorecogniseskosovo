document.addEventListener("DOMContentLoaded", function() {
  // Global app state
  let countries;
  let countryData;
  let selectedCountry = null;
  let hoveredCountry = null; // Track hovered country for connection line updates
  let timelineSelection = null; // Track timeline year selection { year, countries }

  // Timeline playback state
  let isTimelinePlaying = false;
  let timelinePlayTimer = null;
  let timelinePlayIndex = 0;
  let cumulativeRecognitions = 0;
  const TIMELINE_PLAY_INTERVAL = 2500; // ms per year step
  let stats = {
    recognizes: 0,
    notRecognizes: 0
  };
  let allCountries = []; // Array to store all country data for search
  let baseProjectionScale = null;

  // Check for reduced motion preference
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Set up dimensions
  const width = window.innerWidth;
  const height = window.innerHeight;

  // Color palette - enhanced celestial theme
  const colors = {
    recognizes: "#58D68D",       // Bright teal green
    notRecognizes: "#FF7675",    // Coral red
    hover: "#FFF280",            // Sunny yellow
    selected: "#74B9FF",         // Sky blue
    ocean: "#151E3F",            // Deep space blue
    atmosphere: "rgba(132, 190, 255, 0.1)", // Light blue atmosphere
    graticule: "#2C3568",        // Subtle indigo for graticule
    border: "#444B75",           // Mid-tone borders
    text: "#FFFFFF",             // White text
    highlight: "#244AA5",         // Kosovo blue (from Kosovo flag)
    kosovoTerritory: "#244AA5"   // Kosovo blue for territory
  };

  // Kosovo coordinates for connection lines
  const kosovoCoords = [20.9, 42.6]; // [longitude, latitude]

  // Timeline data storage
  let recognitionTimeline = [];

  // Group information for country details
  const groupNames = {
    "UN": "United Nations",
    "NATO": "North Atlantic Treaty Organization",
    "EU": "European Union",
    "OIC": "Organisation of Islamic Cooperation",
    "G20": "Group of Twenty"
  };

  // Create SVG container
  const svg = d3.select("#map").append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("preserveAspectRatio", "xMidYMid meet");

  // ============================================
  // VISUAL ENHANCEMENT FUNCTIONS
  // ============================================

  // Animated counter for stats
  function animateCounter(element, target, duration = 1500) {
    const start = 0;
    const startTime = performance.now();

    element.classList.add('animated');

    function updateCounter(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      // Easing function (easeOutExpo)
      const easeProgress = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.floor(start + (target - start) * easeProgress);

      element.textContent = current;

      if (progress < 1) {
        requestAnimationFrame(updateCounter);
      } else {
        element.textContent = target;
      }
    }

    requestAnimationFrame(updateCounter);
  }

  // Create floating UI particles
  function createUIParticles(containerId, count = 8) {
    const container = document.getElementById(containerId);
    if (!container) return;

    for (let i = 0; i < count; i++) {
      const particle = document.createElement('div');
      particle.className = 'ui-particle';
      particle.style.left = `${Math.random() * 100}%`;
      particle.style.top = `${Math.random() * 100}%`;
      particle.style.animationDelay = `${Math.random() * 5}s`;
      particle.style.animationDuration = `${3 + Math.random() * 4}s`;
      particle.style.animation = `floatParticle ${3 + Math.random() * 4}s ease-in-out ${Math.random() * 5}s infinite`;
      container.appendChild(particle);
    }
  }

  // Initialize timeline
  function initializeTimeline(recognitionData) {
    const timelineMarkers = document.getElementById('timeline-markers');
    const timelineProgress = document.getElementById('timeline-progress');

    if (!timelineMarkers || !recognitionData) return;

    // Group recognitions by year
    const yearData = {};
    let minYear = Infinity;
    let maxYear = 0;

    Object.entries(recognitionData).forEach(([country, data]) => {
      const recognition = data.recognitions?.[0];
      if (recognition?.does_recognise && recognition?.date_of_recognition) {
        const year = new Date(recognition.date_of_recognition).getFullYear();
        if (!isNaN(year)) {
          if (!yearData[year]) {
            yearData[year] = [];
          }
          yearData[year].push({ country, date: recognition.date_of_recognition });
          minYear = Math.min(minYear, year);
          maxYear = Math.max(maxYear, year);
        }
      }
    });

    // Update year labels
    document.getElementById('timeline-start').textContent = minYear;
    document.getElementById('timeline-end').textContent = maxYear;

    // Create markers for each year with recognitions
    const yearRange = maxYear - minYear || 1;
    let totalRecognitions = 0;

    Object.entries(yearData).sort((a, b) => a[0] - b[0]).forEach(([year, countries]) => {
      totalRecognitions += countries.length;
      const position = ((year - minYear) / yearRange) * 100;

      const marker = document.createElement('div');
      marker.className = 'timeline-marker';
      marker.style.left = `${position}%`;
      marker.setAttribute('data-count', `${year}: ${countries.length} countries`);
      marker.setAttribute('data-year', year);

      // Store for interaction
      recognitionTimeline.push({ year: parseInt(year), countries, position });

      marker.addEventListener('click', () => {
        // Pause any ongoing playback
        if (isTimelinePlaying) {
          pauseTimelinePlay();
        }
        // Set play index to this year's position
        const yearIndex = recognitionTimeline.findIndex(t => t.year === parseInt(year));
        if (yearIndex !== -1) {
          timelinePlayIndex = yearIndex;
          // Recalculate cumulative recognitions up to this point
          cumulativeRecognitions = 0;
          for (let i = 0; i <= yearIndex; i++) {
            cumulativeRecognitions += recognitionTimeline[i].countries.length;
          }
        }
        highlightYearRecognitions(parseInt(year), countries);
      });

      timelineMarkers.appendChild(marker);
    });

    // Set progress to 100% (all recognitions up to now)
    timelineProgress.style.width = '100%';
  }

  // Known coordinates for countries not in 110m topoJSON (small islands, etc.)
  const missingCountryCoords = {
    'Tonga': [-175.2, -21.2],
    'Antigua and Barbuda': [-61.8, 17.1],
    'Barbados': [-59.5, 13.2],
    'Dominica': [-61.4, 15.4],
    'Grenada': [-61.7, 12.1],
    'Kiribati': [-157.4, 1.9],
    'Maldives': [73.5, 3.2],
    'Malta': [14.4, 35.9],
    'Marshall Islands': [171.2, 7.1],
    'Mauritius': [57.6, -20.3],
    'Federated States of Micronesia': [158.2, 6.9],
    'Monaco': [7.4, 43.7],
    'Nauru': [166.9, -0.5],
    'Palau': [134.5, 7.5],
    'Saint Kitts and Nevis': [-62.8, 17.3],
    'Saint Lucia': [-60.9, 13.9],
    'Saint Vincent and the Grenadines': [-61.2, 13.3],
    'Samoa': [-172.1, -13.8],
    'San Marino': [12.5, 43.9],
    'Sao Tome and Principe': [6.7, 0.2],
    'Seychelles': [55.5, -4.7],
    'Singapore': [103.8, 1.4],
    'Tuvalu': [179.2, -8.5],
    'Vanuatu': [168.3, -17.7],
    'Cabo Verde': [-23.5, 15.1],
    'Comoros': [43.3, -11.6],
    'Cook Islands': [-159.8, -21.2],
    'Niue': [-169.9, -19.1],
    'Solomon Islands': [160.2, -9.4],
    'Andorra': [1.5, 42.5],
    'Liechtenstein': [9.6, 47.2],
    'Brunei': [114.9, 4.5],
    'Timor Leste': [125.7, -8.8],
    'Lesotho': [28.2, -29.6]
  };

  // Highlight countries recognized in a specific year
  function highlightYearRecognitions(year, countries) {
    const countryNames = countries.map(c => c.country);

    // Stop auto-rotation while timeline is selected
    stopAutoRotation();
    cancelInertia();

    // Find the country features for connection lines and zoom
    const countryFeatures = allCountries.filter(c => countryNames.includes(c.properties.name));

    // Create pseudo-features for missing countries (small islands not in topoJSON)
    const missingCountries = countryNames.filter(name =>
      !countryFeatures.some(f => f.properties.name === name) && missingCountryCoords[name]
    );

    missingCountries.forEach(name => {
      const coords = missingCountryCoords[name];
      // Create a pseudo-feature with just enough info for connection lines
      countryFeatures.push({
        properties: { name, does_recognise: true },
        geometry: { type: 'Point', coordinates: coords },
        // Override centroid calculation for this pseudo-feature
        _centroid: coords
      });
    });

    // Track the timeline selection with features for connection line updates
    timelineSelection = { year, countries: countryNames, features: countryFeatures };

    // Highlight the timeline marker
    document.querySelectorAll('.timeline-marker.highlighted').forEach(m => {
      m.classList.remove('highlighted');
    });
    const marker = document.querySelector(`.timeline-marker[data-year="${year}"]`);
    if (marker) {
      marker.classList.add('highlighted');
    }

    // Keep countries in selected state (no fade out)
    d3.selectAll('.country')
      .transition()
      .duration(200)
      .attr('fill', d => {
        if (d.properties.name === 'Kosovo') return "url(#kosovo-gradient)";
        if (countryNames.includes(d.properties.name)) return "url(#selected-gradient)";
        return d.properties.does_recognise ? "url(#recognizes-gradient)" : "url(#not-recognizes-gradient)";
      });

    // Create connection lines to all selected countries
    createMultipleConnectionLines(countryFeatures);

    // Zoom towards the centroid of selected countries
    if (countryFeatures.length > 0) {
      zoomToTimelineCountries(countryFeatures);
    }
  }

  // Clear timeline selection and restore normal state
  function clearTimelineSelection() {
    if (!timelineSelection) return;

    timelineSelection = null;

    // Clear highlighted marker
    document.querySelectorAll('.timeline-marker.highlighted').forEach(m => {
      m.classList.remove('highlighted');
    });

    // Remove connection lines
    svg.selectAll('.connection-line').remove();

    // Restore country colors
    d3.selectAll('.country')
      .transition()
      .duration(300)
      .attr('fill', d => {
        if (d.properties.name === 'Kosovo') return "url(#kosovo-gradient)";
        return d.properties.does_recognise ? "url(#recognizes-gradient)" : "url(#not-recognizes-gradient)";
      });

    // Reset zoom to default
    svg.transition()
      .duration(600)
      .ease(d3.easeCubicOut)
      .tween("resetZoom", function() {
        const z = d3.interpolate(currentZoom, 1);
        return function(t) {
          currentZoom = z(t);
          const baseScale = baseProjectionScale || projection.scale();
          projection.scale(baseScale * currentZoom);
          redrawGlobePaths();
          applyStrokeScaling(currentZoom);
        };
      })
      .on("end", () => {
        // Resume auto-rotation after zoom reset
        scheduleAutoRotation();
      });

    // Also reset playback state
    pauseTimelinePlay();
    resetTimelinePlayState();

    // Hide hidden countries indicator
    const indicator = document.getElementById('hidden-countries-indicator');
    if (indicator) indicator.style.display = 'none';
  }

  // Toggle timeline play/pause (called from HTML button)
  window.toggleTimelinePlay = function() {
    if (isTimelinePlaying) {
      pauseTimelinePlay();
    } else {
      startTimelinePlay();
    }
  };

  // Start playing the timeline from current position
  function startTimelinePlay() {
    if (recognitionTimeline.length === 0) return;

    // Clear any existing country selection
    if (selectedCountry) {
      selectedCountry = null;
      svg.selectAll('.connection-line').remove();
      hideModal();
    }

    isTimelinePlaying = true;
    updatePlayButton(true);

    // If at the end or not started, restart from beginning
    if (timelinePlayIndex >= recognitionTimeline.length) {
      timelinePlayIndex = 0;
      cumulativeRecognitions = 0;
      clearTimelineSelectionVisuals();
    }

    // Play current step immediately
    stepTimelinePlay();

    // Then set interval for subsequent steps
    timelinePlayTimer = setInterval(() => {
      timelinePlayIndex++;
      if (timelinePlayIndex >= recognitionTimeline.length) {
        // End of timeline - stop playing
        pauseTimelinePlay();
        return;
      }
      stepTimelinePlay();
    }, TIMELINE_PLAY_INTERVAL);
  }

  // Pause timeline playback
  function pauseTimelinePlay() {
    isTimelinePlaying = false;
    updatePlayButton(false);

    if (timelinePlayTimer) {
      clearInterval(timelinePlayTimer);
      timelinePlayTimer = null;
    }
  }

  // Step to the current timeline index
  function stepTimelinePlay() {
    if (timelinePlayIndex >= recognitionTimeline.length) return;

    const entry = recognitionTimeline[timelinePlayIndex];
    cumulativeRecognitions += entry.countries.length;

    // Use existing highlight function
    highlightYearRecognitions(entry.year, entry.countries);

    // Update counter display
    updatePlayCounter(entry.year, cumulativeRecognitions);

    // Update progress bar
    updatePlayProgress();
  }

  // Update play button visual state
  function updatePlayButton(playing) {
    const btn = document.getElementById('timeline-play-btn');
    if (!btn) return;

    if (playing) {
      btn.classList.add('playing');
      btn.title = 'Pause timeline';
    } else {
      btn.classList.remove('playing');
      btn.title = 'Play timeline';
    }
  }

  // Update the counter display during playback
  function updatePlayCounter(year, total) {
    const counter = document.getElementById('timeline-play-counter');
    if (counter) {
      counter.textContent = `${year}: ${total} total`;
      counter.classList.add('visible');
    }
  }

  // Update progress bar during playback (currently disabled - markers provide sufficient feedback)
  function updatePlayProgress() {
    // No-op: Progress bar filling disabled per design decision
    // Timeline markers already provide clear visual feedback during playback
  }

  // Reset timeline playback state
  function resetTimelinePlayState() {
    timelinePlayIndex = 0;
    cumulativeRecognitions = 0;
    const counter = document.getElementById('timeline-play-counter');
    if (counter) {
      counter.classList.remove('visible');
    }
  }

  // Clear just the visuals without resetting zoom (for starting playback)
  function clearTimelineSelectionVisuals() {
    timelineSelection = null;
    document.querySelectorAll('.timeline-marker.highlighted').forEach(m => {
      m.classList.remove('highlighted');
    });
    svg.selectAll('.connection-line').remove();
    d3.selectAll('.country')
      .attr('fill', d => {
        if (d.properties.name === 'Kosovo') return "url(#kosovo-gradient)";
        return d.properties.does_recognise ? "url(#recognizes-gradient)" : "url(#not-recognizes-gradient)";
      });
  }

  // Create or update connection line from country to Kosovo
  function createConnectionLine(countryFeature, skipRemove = false) {
    // Remove existing connection lines unless we're updating
    if (!skipRemove) {
      svg.selectAll('.connection-line').remove();
    }

    if (!countryFeature.properties.does_recognise) return;
    if (countryFeature.properties.name === 'Kosovo') return;

    const countryCentroid = d3.geoCentroid(countryFeature);

    // Check if both points are visible on the globe
    const countryVisible = isPointVisible(countryCentroid);
    const kosovoVisible = isPointVisible(kosovoCoords);

    if (!countryVisible || !kosovoVisible) {
      // Hide line if points not visible
      svg.selectAll('.connection-line').style('opacity', 0);
      return;
    }

    // Create curved path between country and Kosovo
    const sourceProj = projection(countryCentroid);
    const targetProj = projection(kosovoCoords);

    if (!sourceProj || !targetProj) return;

    // Calculate control point for curve
    const midX = (sourceProj[0] + targetProj[0]) / 2;
    const midY = (sourceProj[1] + targetProj[1]) / 2;
    const distance = Math.sqrt(
      Math.pow(targetProj[0] - sourceProj[0], 2) +
      Math.pow(targetProj[1] - sourceProj[1], 2)
    );

    // Curve outward from center
    const curveOffset = Math.min(distance * 0.3, 50);
    const angle = Math.atan2(targetProj[1] - sourceProj[1], targetProj[0] - sourceProj[0]) + Math.PI / 2;
    const controlX = midX + Math.cos(angle) * curveOffset;
    const controlY = midY + Math.sin(angle) * curveOffset;

    // Create path data
    const pathData = `M ${sourceProj[0]},${sourceProj[1]} Q ${controlX},${controlY} ${targetProj[0]},${targetProj[1]}`;

    // Check if line already exists - update it instead of recreating
    let existingLine = svg.select('.connection-line');
    if (existingLine.empty()) {
      svg.append('path')
        .attr('class', 'connection-line')
        .attr('d', pathData)
        .style('stroke', 'url(#connection-gradient)')
        .style('opacity', 1);
    } else {
      // Update existing line path without restarting animation
      existingLine
        .attr('d', pathData)
        .style('opacity', 1);
    }
  }

  // Create connection lines for multiple countries (for timeline selection)
  function createMultipleConnectionLines(countryFeatures) {
    // Remove existing connection lines
    svg.selectAll('.connection-line').remove();

    let created = [];
    let skippedNoRecognize = [];
    let skippedNotVisible = [];

    countryFeatures.forEach((countryFeature, index) => {
      const name = countryFeature.properties.name;
      if (!countryFeature.properties.does_recognise) {
        skippedNoRecognize.push(name);
        return;
      }
      if (name === 'Kosovo') return;

      const pathData = calculateConnectionPath(countryFeature);
      if (!pathData) {
        skippedNotVisible.push(name);
        return;
      }

      created.push(name);
      svg.append('path')
        .attr('class', 'connection-line')
        .attr('data-country', name)
        .attr('d', pathData)
        .style('stroke', 'url(#connection-gradient)')
        .style('opacity', 1);
    });

    // Only log summary once, not during every animation frame
    if (created.length > 0 || skippedNotVisible.length > 0) {
      // Update indicator for hidden countries
      updateHiddenCountriesIndicator(created.length, skippedNotVisible);
    }
  }

  // Show indicator when some countries are on the back of the globe
  function updateHiddenCountriesIndicator(visibleCount, hiddenCountries) {
    let indicator = document.getElementById('hidden-countries-indicator');

    // Hide indicator if modal is open or no hidden countries
    const modal = document.querySelector('.modal');
    const isModalOpen = modal && modal.classList.contains('show');

    if (hiddenCountries.length === 0 || isModalOpen) {
      if (indicator) indicator.style.display = 'none';
      return;
    }

    if (!indicator) {
      // Create indicator element - positioned below timeline, matching UI color scheme
      indicator = document.createElement('div');
      indicator.id = 'hidden-countries-indicator';
      indicator.style.cssText = `
        position: fixed;
        bottom: 55px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(20, 30, 70, 0.85);
        border: 1px solid rgba(88, 214, 141, 0.2);
        border-radius: 15px;
        padding: 6px 14px;
        color: rgba(255, 255, 255, 0.7);
        font-size: 11px;
        z-index: 100;
        pointer-events: none;
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
      `;
      document.body.appendChild(indicator);
    }

    const hiddenNames = hiddenCountries.slice(0, 2).join(', ');
    const more = hiddenCountries.length > 2 ? ` +${hiddenCountries.length - 2} more` : '';
    indicator.innerHTML = `<span style="color: #58D68D; margin-right: 4px;">↻</span> Rotate to see: ${hiddenNames}${more}`;
    indicator.style.display = 'block';
  }

  // Update existing connection lines for multiple countries (during rotation)
  function updateMultipleConnectionLines(countryFeatures) {
    countryFeatures.forEach(countryFeature => {
      if (!countryFeature.properties.does_recognise) return;
      if (countryFeature.properties.name === 'Kosovo') return;

      const countryName = countryFeature.properties.name;
      const existingLine = svg.select(`.connection-line[data-country="${countryName}"]`);
      const pathData = calculateConnectionPath(countryFeature);

      if (pathData) {
        if (existingLine.empty()) {
          // Line doesn't exist, create it
          svg.append('path')
            .attr('class', 'connection-line')
            .attr('data-country', countryName)
            .attr('d', pathData)
            .style('stroke', 'url(#connection-gradient)')
            .style('opacity', 1);
        } else {
          // Update existing line
          existingLine.attr('d', pathData).style('opacity', 1);
        }
      } else {
        // Hide line if not visible
        if (!existingLine.empty()) {
          existingLine.style('opacity', 0);
        }
      }
    });
  }

  // Calculate connection path between a country and Kosovo
  function calculateConnectionPath(countryFeature) {
    // Use _centroid for pseudo-features (small islands), otherwise calculate from geometry
    const countryCentroid = countryFeature._centroid || d3.geoCentroid(countryFeature);

    // Check if both points are visible on the globe
    const countryVisible = isPointVisible(countryCentroid);
    const kosovoVisible = isPointVisible(kosovoCoords);

    if (!countryVisible || !kosovoVisible) return null;

    // Create curved path between country and Kosovo
    const sourceProj = projection(countryCentroid);
    const targetProj = projection(kosovoCoords);

    if (!sourceProj || !targetProj) return null;

    // Calculate control point for curve
    const midX = (sourceProj[0] + targetProj[0]) / 2;
    const midY = (sourceProj[1] + targetProj[1]) / 2;
    const distance = Math.sqrt(
      Math.pow(targetProj[0] - sourceProj[0], 2) +
      Math.pow(targetProj[1] - sourceProj[1], 2)
    );

    // Curve outward from center
    const curveOffset = Math.min(distance * 0.3, 50);
    const angle = Math.atan2(targetProj[1] - sourceProj[1], targetProj[0] - sourceProj[0]) + Math.PI / 2;
    const controlX = midX + Math.cos(angle) * curveOffset;
    const controlY = midY + Math.sin(angle) * curveOffset;

    return `M ${sourceProj[0]},${sourceProj[1]} Q ${controlX},${controlY} ${targetProj[0]},${targetProj[1]}`;
  }

  // Zoom towards the centroid of timeline-selected countries
  function zoomToTimelineCountries(countryFeatures) {
    if (countryFeatures.length === 0) return;

    // Calculate distances from Kosovo for each country
    const centroids = countryFeatures.map(f => f._centroid || d3.geoCentroid(f));
    const distances = centroids.map(c => d3.geoDistance(c, kosovoCoords));
    const maxDistance = Math.max(...distances);

    // Check if countries span different hemispheres (relative to Kosovo)
    // If any country is more than 90° from Kosovo, some will be on back of globe
    const hasDistantCountries = maxDistance > Math.PI / 2; // > 90°

    let targetLon, targetLat;

    if (hasDistantCountries) {
      // Countries are spread across hemispheres - center on Kosovo
      // This ensures Kosovo is visible and nearby countries show connection lines
      // Apply slight offset towards the nearby countries for better framing
      const nearbyCountries = centroids.filter((c, i) => distances[i] < Math.PI / 2);
      if (nearbyCountries.length > 0) {
        // Average of nearby countries and Kosovo
        const nearbyAvgLon = nearbyCountries.reduce((s, c) => s + c[0], 0) / nearbyCountries.length;
        const nearbyAvgLat = nearbyCountries.reduce((s, c) => s + c[1], 0) / nearbyCountries.length;
        // Blend 70% Kosovo, 30% nearby average
        targetLon = kosovoCoords[0] * 0.7 + nearbyAvgLon * 0.3;
        targetLat = kosovoCoords[1] * 0.7 + nearbyAvgLat * 0.3;
      } else {
        // All countries are far - just center on Kosovo
        targetLon = kosovoCoords[0];
        targetLat = kosovoCoords[1];
      }
    } else {
      // All countries are relatively close - use weighted average
      let sumLon = kosovoCoords[0] * 2; // Weight Kosovo more heavily
      let sumLat = kosovoCoords[1] * 2;
      let count = 2;

      centroids.forEach(c => {
        sumLon += c[0];
        sumLat += c[1];
        count++;
      });

      targetLon = sumLon / count;
      targetLat = sumLat / count;
    }

    const targetRotation = [-targetLon, -targetLat, 0];

    // Less zoom for distant countries, more zoom for nearby
    const targetZoom = maxDistance > Math.PI / 3 ? 1.2 : 1.5;

    svg.transition()
      .duration(800)
      .ease(d3.easeCubicInOut)
      .tween("rotate", function() {
        const r = d3.interpolate(projection.rotate(), targetRotation);
        const z = d3.interpolate(currentZoom, targetZoom);
        return function(t) {
          currentRotation = r(t);
          currentZoom = z(t);
          projection.rotate(currentRotation);
          const baseScale = baseProjectionScale || projection.scale();
          projection.scale(baseScale * currentZoom);
          redrawGlobePaths();
          applyStrokeScaling(currentZoom);
          // Update connection lines during zoom
          if (timelineSelection && timelineSelection.features) {
            createMultipleConnectionLines(timelineSelection.features);
          }
        };
      });
  }

  // Update connection lines (called during globe interactions)
  function updateConnectionLines() {
    if (selectedCountry && selectedCountry.properties.does_recognise) {
      createConnectionLine(selectedCountry, true); // Update mode - don't recreate
    } else if (timelineSelection && timelineSelection.features) {
      updateMultipleConnectionLines(timelineSelection.features);
    } else if (hoveredCountry && hoveredCountry.properties.does_recognise) {
      createConnectionLine(hoveredCountry, true); // Update mode - don't recreate
    }
  }

  // Check if a point is visible on the current globe rotation
  function isPointVisible(coords) {
    const rotate = projection.rotate();
    const center = [-rotate[0], -rotate[1]];
    const distance = d3.geoDistance(coords, center);
    return distance < Math.PI / 2;
  }

  // Create cosmic background with gradient
  const backgroundGradient = svg.append("defs")
    .append("radialGradient")
    .attr("id", "cosmic-background-gradient")
    .attr("cx", "50%")
    .attr("cy", "50%")
    .attr("r", "50%");

  backgroundGradient.append("stop")
    .attr("offset", "0%")
    .attr("stop-color", "#1F2766"); // Inner - lighter deep blue

  backgroundGradient.append("stop")
    .attr("offset", "70%")
    .attr("stop-color", "#151E3F"); // Outer - deep space blue

  backgroundGradient.append("stop")
    .attr("offset", "100%")
    .attr("stop-color", "#0F1635"); // Edge - darkest blue

  // Connection line gradient
  const connectionGradient = svg.select("defs")
    .append("linearGradient")
    .attr("id", "connection-gradient")
    .attr("gradientUnits", "userSpaceOnUse");

  connectionGradient.append("stop")
    .attr("offset", "0%")
    .attr("stop-color", "#74B9FF")
    .attr("stop-opacity", 0.8);

  connectionGradient.append("stop")
    .attr("offset", "50%")
    .attr("stop-color", "#58D68D")
    .attr("stop-opacity", 1);

  connectionGradient.append("stop")
    .attr("offset", "100%")
    .attr("stop-color", "#FFD93D")
    .attr("stop-opacity", 0.8);

  // Country gradient for recognizing countries
  const recognizesGradient = svg.select("defs")
    .append("radialGradient")
    .attr("id", "recognizes-gradient")
    .attr("cx", "30%")
    .attr("cy", "30%")
    .attr("r", "70%");

  recognizesGradient.append("stop")
    .attr("offset", "0%")
    .attr("stop-color", "#7DEFA1"); // Lighter green

  recognizesGradient.append("stop")
    .attr("offset", "100%")
    .attr("stop-color", "#3CB371"); // Darker green

  // Country gradient for non-recognizing countries
  const notRecognizesGradient = svg.select("defs")
    .append("radialGradient")
    .attr("id", "not-recognizes-gradient")
    .attr("cx", "30%")
    .attr("cy", "30%")
    .attr("r", "70%");

  notRecognizesGradient.append("stop")
    .attr("offset", "0%")
    .attr("stop-color", "#FF9A9A"); // Lighter red

  notRecognizesGradient.append("stop")
    .attr("offset", "100%")
    .attr("stop-color", "#E55050"); // Darker red

  // Kosovo special gradient
  const kosovoGradient = svg.select("defs")
    .append("radialGradient")
    .attr("id", "kosovo-gradient")
    .attr("cx", "50%")
    .attr("cy", "50%")
    .attr("r", "70%");

  kosovoGradient.append("stop")
    .attr("offset", "0%")
    .attr("stop-color", "#4A7FD5"); // Lighter blue

  kosovoGradient.append("stop")
    .attr("offset", "100%")
    .attr("stop-color", "#1A3A75"); // Darker blue

  // Hover gradient
  const hoverGradient = svg.select("defs")
    .append("radialGradient")
    .attr("id", "hover-gradient")
    .attr("cx", "30%")
    .attr("cy", "30%")
    .attr("r", "70%");

  hoverGradient.append("stop")
    .attr("offset", "0%")
    .attr("stop-color", "#FFFFA0");

  hoverGradient.append("stop")
    .attr("offset", "100%")
    .attr("stop-color", "#FFD700");

  // Selected gradient
  const selectedGradient = svg.select("defs")
    .append("radialGradient")
    .attr("id", "selected-gradient")
    .attr("cx", "30%")
    .attr("cy", "30%")
    .attr("r", "70%");

  selectedGradient.append("stop")
    .attr("offset", "0%")
    .attr("stop-color", "#A0D2FF");

  selectedGradient.append("stop")
    .attr("offset", "100%")
    .attr("stop-color", "#4A90D9");

  // Create background for ocean
  svg.append("rect")
    .attr("width", width)
    .attr("height", height)
    .attr("fill", "url(#cosmic-background-gradient)");

  // Create a group for all map elements
  const g = svg.append("g");
  const overlayGroup = svg.append("g").attr("class", "overlay-group"); // Always on top

  // Set up projection - Use Orthographic for a globe view
  const projection = d3.geoOrthographic()
    .scale(Math.min(width, height) / 3.2)
    .translate([width / 2, height / 2])
    .precision(0.1)
    .rotate([0, -20, 0]); // Initial rotation to show Kosovo region

  const path = d3.geoPath().projection(projection);
  baseProjectionScale = projection.scale();

  // Enhanced globe interaction behavior with rotation
  let isDragging = false;
  let rotationTimer = null;
  let rotationResumeTimeout = null;
  let inertiaTimer = null;
  let currentRotation = [0, -20, 0];
  let targetRotation = [0, -20, 0];
  let currentZoom = 1;
  let lastDragTimestamp = null;
  let dragVelocity = 0;
  let velocityHistory = [];  // Track recent velocities for smoothing
  const velocityHistorySize = 5;  // Number of samples to average

  // References to frequently updated SVG elements
  let sphere = null;
  let atmosphere = null;
  let graticule = null;
  let countryPaths = null;
  let countryBorders = null;
  let countryHighlights = null;
  let kosovoIndicator = null;

  const baseRotationSpeedDegPerSec = 2.5;
  const autoRotationDelayMs = 6000;
  const inertiaDecay = 0.97;        // Higher = smoother, longer coast (was 0.94)
  const inertiaMinSpeed = 0.008;    // Lower = continues longer (was 0.05)
  const rotationSensitivity = 0.25;
  let dragVelocityY = 0;            // Track vertical velocity too

  function updateKosovoIndicator() {
    if (!kosovoIndicator) return;

    const visible = isPointVisible(kosovoCoords);
    const projected = projection(kosovoCoords);

    if (visible && projected) {
      const beamHeight = 70 / Math.sqrt(currentZoom); // Scale with zoom
      const labelY = -beamHeight - 10;

      kosovoIndicator
        .attr("transform", `translate(${projected[0]}, ${projected[1]})`)
        .style("opacity", 1);

      // Update all beam lines
      kosovoIndicator.selectAll(".kosovo-indicator-beam, .kosovo-indicator-beam-glow, .kosovo-indicator-beam-core")
        .attr("y1", -6)
        .attr("y2", -beamHeight);

      kosovoIndicator.select(".kosovo-indicator-label")
        .attr("y", labelY);

      // Always raise to top after positioning
      kosovoIndicator.raise();
    } else {
      kosovoIndicator.style("opacity", 0);
    }
  }

  function redrawGlobePaths() {
    if (sphere) sphere.attr("d", path);
    if (atmosphere) atmosphere.attr("d", path);
    if (graticule) graticule.attr("d", path);
    if (countryPaths) countryPaths.attr("d", path);
    if (countryBorders) countryBorders.attr("d", path);
    if (countryHighlights) countryHighlights.attr("d", path);
    // Update connection lines to follow globe rotation/zoom
    updateConnectionLines();
    // Update Kosovo location indicator
    updateKosovoIndicator();
  }

  function applyRotation() {
    projection.rotate(currentRotation);
    redrawGlobePaths();
  }

  function applyStrokeScaling(zoomLevel = 1) {
    if (!countryPaths) {
      return;
    }

    const effectiveZoom = Math.max(zoomLevel, 0.0001);
    const strokeScale = 1 / effectiveZoom;

    countryPaths.attr("stroke-width", 0.3 * strokeScale);

    if (countryBorders) {
      countryBorders.attr("stroke-width", 0.3 * strokeScale);
    }

    if (countryHighlights) {
      countryHighlights.attr("stroke-width", 0.3 * strokeScale);
    }
  }

  let integrityBanner = null;

  function showIntegrityBanner(message) {
    if (integrityBanner) {
      integrityBanner.querySelector("span").textContent = message;
      return;
    }

    integrityBanner = document.createElement("div");
    integrityBanner.className = "globe-integrity-overlay";
    integrityBanner.innerHTML = `<span>${message}</span>`;
    Object.assign(integrityBanner.style, {
      position: "absolute",
      top: "20px",
      right: "20px",
      maxWidth: "320px",
      padding: "14px 18px",
      background: "rgba(219, 68, 55, 0.92)",
      color: "#ffffff",
      fontSize: "14px",
      lineHeight: "1.5",
      borderRadius: "8px",
      boxShadow: "0 12px 30px rgba(0, 0, 0, 0.4)",
      zIndex: "9999",
      pointerEvents: "none",
      fontFamily: "Inter, sans-serif"
    });

    document.body.appendChild(integrityBanner);
  }

  function hideIntegrityBanner() {
    if (integrityBanner && integrityBanner.parentNode) {
      integrityBanner.parentNode.removeChild(integrityBanner);
      integrityBanner = null;
    }
  }

  function ensureRenderIntegrity(context) {
    const sphereExists = !!svg.select("path.sphere").node();
    const countryCount = g.selectAll("path.country").size();

    if (!sphereExists || countryCount === 0) {
      console.error(`[IntegrityCheck] Missing globe primitives after ${context}. sphere=${sphereExists}, countries=${countryCount}`);
      showIntegrityBanner(
        "We couldn’t finish drawing the globe. Please refresh the page and check the console logs for details."
      );
      return false;
    }

    hideIntegrityBanner();
    return true;
  }

  function stopAutoRotation() {
    if (rotationTimer) {
      rotationTimer.stop();
      rotationTimer = null;
    }
    if (rotationResumeTimeout) {
      clearTimeout(rotationResumeTimeout);
      rotationResumeTimeout = null;
    }
  }

  function scheduleAutoRotation(delay = autoRotationDelayMs) {
    if (rotationResumeTimeout) {
      clearTimeout(rotationResumeTimeout);
    }
    rotationResumeTimeout = setTimeout(() => {
      rotationResumeTimeout = null;
      startAutoRotation();
    }, delay);
  }

  function startAutoRotation() {
    if (rotationTimer || selectedCountry || isDragging) {
      if (!rotationTimer) {
        scheduleAutoRotation(500);
      }
      return;
    }

    cancelInertia();
    let previousElapsed = null;

    rotationTimer = d3.timer((elapsed) => {
      if (selectedCountry || isDragging) {
        stopAutoRotation();
        return;
      }

      if (previousElapsed !== null) {
        const deltaSeconds = (elapsed - previousElapsed) / 1000;
        const speed = baseRotationSpeedDegPerSec / currentZoom;
        currentRotation[0] += speed * deltaSeconds;
        applyRotation();
      }

      previousElapsed = elapsed;
    });
  }

  function cancelInertia() {
    if (inertiaTimer) {
      inertiaTimer.stop();
      inertiaTimer = null;
    }
    dragVelocity = 0;
    dragVelocityY = 0;
  }

  function startInertia() {
    // Save velocities BEFORE canceling (cancelInertia resets them)
    const savedVelocityX = dragVelocity;
    const savedVelocityY = dragVelocityY;

    cancelInertia();

    const totalVelocity = Math.sqrt(savedVelocityX * savedVelocityX + savedVelocityY * savedVelocityY);
    if (totalVelocity < inertiaMinSpeed || selectedCountry) {
      scheduleAutoRotation();
      return;
    }

    // Scale down the velocity for smoother motion
    let velocityX = savedVelocityX * 0.1;
    let velocityY = savedVelocityY * 0.1;
    let previousElapsed = null;

    inertiaTimer = d3.timer((elapsed) => {
      if (selectedCountry || isDragging) {
        cancelInertia();
        return;
      }

      if (previousElapsed !== null) {
        const deltaSeconds = (elapsed - previousElapsed) / 1000;

        // Apply velocity with smooth easing
        currentRotation[0] += velocityX * deltaSeconds;
        currentRotation[1] -= velocityY * deltaSeconds;

        // Clamp vertical rotation
        currentRotation[1] = Math.max(-80, Math.min(80, currentRotation[1]));

        applyRotation();

        // Apply decay (exponential slowdown for smooth feel)
        const decayFactor = Math.pow(inertiaDecay, deltaSeconds * 60);
        velocityX *= decayFactor;
        velocityY *= decayFactor;

        // Check if we've slowed down enough to stop
        const currentSpeed = Math.sqrt(velocityX * velocityX + velocityY * velocityY);
        if (currentSpeed < inertiaMinSpeed) {
          cancelInertia();
          scheduleAutoRotation();
        }
      }

      previousElapsed = elapsed;
    });
  }

  const dragBehavior = d3.drag()
    .filter((event) => {
      // Allow drag on any mouse button, prevent on right-click
      return !event.ctrlKey && !event.button;
    })
    .on("start", (event) => {
      if (selectedCountry) return;
      stopAutoRotation();
      cancelInertia();
      isDragging = true;
      dragVelocity = 0;
      dragVelocityY = 0;
      velocityHistory = [];  // Clear velocity history
      lastDragTimestamp = event.sourceEvent ? event.sourceEvent.timeStamp : Date.now();
    })
    .on("drag", (event) => {
      if (selectedCountry) return;

      const now = event.sourceEvent ? event.sourceEvent.timeStamp : Date.now();
      const deltaX = event.dx || 0;
      const deltaY = event.dy || 0;

      currentRotation[0] += deltaX * rotationSensitivity;
      currentRotation[1] -= deltaY * rotationSensitivity;
      currentRotation[1] = Math.max(-80, Math.min(80, currentRotation[1]));
      applyRotation();

      // Track velocity history for smooth inertia
      if (lastDragTimestamp !== null) {
        const deltaMs = Math.max(1, now - lastDragTimestamp);
        const deltaSeconds = deltaMs / 1000;
        const vx = (deltaX * rotationSensitivity) / deltaSeconds;
        const vy = (deltaY * rotationSensitivity) / deltaSeconds;

        // Add to velocity history
        velocityHistory.push({ vx, vy });

        // Keep only last N samples
        if (velocityHistory.length > velocityHistorySize) {
          velocityHistory.shift();
        }
      }

      lastDragTimestamp = now;
    })
    .on("end", () => {
      if (selectedCountry) {
        isDragging = false;
        lastDragTimestamp = null;
        dragVelocity = 0;
        dragVelocityY = 0;
        velocityHistory = [];
        return;
      }

      isDragging = false;
      lastDragTimestamp = null;

      // Calculate smoothed velocity from recent history
      if (velocityHistory.length > 0) {
        // Use average of recent velocities (weighted by recency)
        const len = velocityHistory.length;
        let totalWeight = 0;
        let weightedVx = 0;
        let weightedVy = 0;

        velocityHistory.forEach((v, i) => {
          // More recent samples get higher weight
          const weight = (i + 1) / len;
          weightedVx += v.vx * weight;
          weightedVy += v.vy * weight;
          totalWeight += weight;
        });

        if (totalWeight > 0) {
          dragVelocity = weightedVx / totalWeight;
          dragVelocityY = weightedVy / totalWeight;
        }
      }

      velocityHistory = [];

      // Start inertia if there's any significant velocity
      const totalVelocity = Math.sqrt(dragVelocity * dragVelocity + dragVelocityY * dragVelocityY);
      if (totalVelocity > inertiaMinSpeed) {
        startInertia();
      } else {
        scheduleAutoRotation();
      }
    });

  svg.call(dragBehavior);

  // Define zoom behavior used for country focus and programmatic zoom
  const zoomBehavior = d3.zoom()
    .scaleExtent([0.85, 4])
    .on("zoom", (event) => {
      // Only update if triggered programmatically (not by wheel - we handle that separately)
      if (event.sourceEvent && event.sourceEvent.type === "wheel") return;
      currentZoom = event.transform.k;
      const baseScale = baseProjectionScale || projection.scale();
      projection.scale(baseScale * currentZoom);
      redrawGlobePaths();
      applyStrokeScaling(currentZoom);
    });

  svg.call(zoomBehavior);

  // Direct wheel handler for smoother, synchronized zoom
  svg.on("wheel.zoom", function(event) {
    event.preventDefault();
    const delta = -event.deltaY * 0.001;
    const newZoom = Math.max(0.85, Math.min(4, currentZoom * (1 + delta)));
    if (newZoom !== currentZoom) {
      currentZoom = newZoom;
      const baseScale = baseProjectionScale || projection.scale();
      projection.scale(baseScale * currentZoom);
      redrawGlobePaths();
      applyStrokeScaling(currentZoom);
      // Keep d3.zoom in sync for programmatic operations
      svg.call(zoomBehavior.transform, d3.zoomIdentity.scale(currentZoom));
    }
  }, { passive: false });

    // Enhanced reset view with smooth return to auto-rotation
  function reset() {
    stopAutoRotation();
    cancelInertia();

    // Stop any timeline playback
    pauseTimelinePlay();
    resetTimelinePlayState();

    svg.interrupt();
    d3.interrupt(svg.node());

    if (selectedCountry) {
      d3.selectAll(".country")
        .classed("selected-country", false)
        .classed("hovered-country", false)
        .transition()
        .duration(300)
        .attr("fill", d => {
          if (d.properties.name === "Kosovo") {
            return "url(#kosovo-gradient)";
          }
          return d.properties.does_recognise ? "url(#recognizes-gradient)" : "url(#not-recognizes-gradient)";
        });

      if (countryBorders) {
        countryBorders
          .classed("selected-country", false)
          .classed("hovered-country", false)
          .attr("stroke", colors.border);
      }

      if (countryHighlights) {
        countryHighlights
          .classed("selected-country", false)
          .classed("hovered-country", false)
          .attr("stroke", colors.highlight);
      }

      selectedCountry = null;
      svg.selectAll('.connection-line').remove();
      hideModal();
    }

    // Reset both zoom and rotation to initial state
    const initialRotation = [0, -20, 0];

    svg.transition()
      .duration(600)
      .ease(d3.easeCubicOut)
      .call(zoomBehavior.transform, d3.zoomIdentity)
      .tween("resetRotation", function() {
        const r = d3.interpolate(currentRotation, initialRotation);
        const z = d3.interpolate(currentZoom, 1);
        return function(t) {
          currentRotation = r(t);
          currentZoom = z(t);
          projection.rotate(currentRotation);
          const baseScale = baseProjectionScale || projection.scale();
          projection.scale(baseScale * currentZoom);
          redrawGlobePaths();
          applyStrokeScaling(currentZoom);
        };
      })
      .on("end", () => {
        scheduleAutoRotation(1000);
        ensureRenderIntegrity("reset");
      });
  }
  function getCountryTargetScale(feature) {
    const bounds = path.bounds(feature);
    const dx = Math.abs(bounds[1][0] - bounds[0][0]);
    const dy = Math.abs(bounds[1][1] - bounds[0][1]);
    const maxDim = Math.max(dx, dy) || 1;
    const padding = 0.9;
    const estimated = Math.min(3.2, Math.max(1.2, (Math.min(width, height) * padding) / maxDim));

    const tinyCountries = new Set(["Kosovo", "Luxembourg", "Singapore", "Qatar", "Belgium", "Netherlands"]);
    const hugeCountries = new Set(["Russia", "Canada", "United States", "China", "Brazil", "Australia"]);

    if (tinyCountries.has(feature.properties.name)) {
      return Math.min(3.2, Math.max(estimated, 2.4));
    }
    if (hugeCountries.has(feature.properties.name)) {
      return Math.max(1.2, Math.min(estimated, 1.6));
    }
    return estimated;
  }

  function zoomToCountry(feature) {
    stopAutoRotation();
    cancelInertia();
    isDragging = false;

    svg.interrupt();
    d3.interrupt(svg.node());

    const centroid = d3.geoCentroid(feature);
    const currentRotate = projection.rotate();
    const targetRotate = [-centroid[0], -centroid[1], 0];

    const rotationInterpolator = d3.interpolate(currentRotate, targetRotate);

    d3.transition()
      .duration(900)
      .ease(d3.easeCubicOut)
      .tween("rotate", () => {
        return (t) => {
          const newRotation = rotationInterpolator(t);
          currentRotation = newRotation.slice();
          applyRotation();
        };
      })
      .on("end", () => {
        const targetScale = getCountryTargetScale(feature);
        svg.transition()
          .duration(650)
          .ease(d3.easeCubicOut)
          .call(zoomBehavior.transform, d3.zoomIdentity.scale(targetScale))
          .on("end", () => {
            currentZoom = targetScale;
            const baseScale = baseProjectionScale || projection.scale();
            projection.scale(baseScale * currentZoom);
            redrawGlobePaths();
            applyStrokeScaling(currentZoom);
            ensureRenderIntegrity(`zoomToCountry:${feature.properties.name}`);
          });
      });
  }

// Reset zoom when clicking on empty map area
  svg.on("click", function(event) {
    if (event.target.tagName === "svg" || event.target.tagName === "rect") {
      // Clear timeline selection if active
      if (timelineSelection) {
        clearTimelineSelection();
      }
      reset();
    }
  });

  // Add a comet effect that occasionally crosses the sky (with reduced frequency)
  function addComet() {
    // Create a comet with a glowing trail
    const cometGroup = svg.append("g")
      .attr("class", "comet")
      .style("opacity", 0);

    // Create comet tail gradient
    const cometGradient = svg.append("defs")
      .append("linearGradient")
      .attr("id", "comet-gradient")
      .attr("x1", "0%")
      .attr("y1", "0%")
      .attr("x2", "100%")
      .attr("y2", "0%");

    cometGradient.append("stop")
      .attr("offset", "0%")
      .attr("stop-color", "rgba(255, 255, 255, 0.9)");

    cometGradient.append("stop")
      .attr("offset", "20%")
      .attr("stop-color", "rgba(200, 225, 255, 0.7)");

    cometGradient.append("stop")
      .attr("offset", "100%")
      .attr("stop-color", "rgba(100, 185, 255, 0)");

    // Add the comet's tail
    cometGroup.append("line")
      .attr("class", "comet-tail")
      .attr("stroke", "url(#comet-gradient)")
      .attr("stroke-width", 2)
      .attr("x1", 0)
      .attr("y1", 0)
      .attr("x2", -100)
      .attr("y2", 0);

    // Add the comet's head
    cometGroup.append("circle")
      .attr("class", "comet-head")
      .attr("r", 2)
      .attr("fill", "#ffffff")
      .attr("filter", "url(#glow)");

    // Animate the comet across the sky
    function animateComet() {
      // Reset position
      const startX = -50;
      const startY = Math.random() * height * 0.7 + height * 0.15;
      const endX = width + 50;
      const endY = Math.random() * height * 0.7 + height * 0.15;

      cometGroup.attr("transform", `translate(${startX}, ${startY}) rotate(${Math.atan2(endY - startY, endX - startX) * 180 / Math.PI})`);

      // Make visible and animate across the screen
      cometGroup.style("opacity", 1)
        .transition()
        .duration(3000)
        .ease(d3.easeLinear)
        .attr("transform", `translate(${endX}, ${endY}) rotate(${Math.atan2(endY - startY, endX - startX) * 180 / Math.PI})`)
        .style("opacity", 0);

      // Schedule next appearance with much less frequency (60-90 seconds instead of 10-25)
      setTimeout(animateComet, Math.random() * 30000 + 60000);
    }

    // Start the comet animation after a longer delay
    setTimeout(animateComet, 15000); // First appearance after 15 seconds
  }

  // Launch a comet after the globe loads (skip if reduced motion preferred)
  if (!prefersReducedMotion) {
    setTimeout(addComet, 5000);
  }

  // Add shooting stars effect (more frequent than comets)
  function addShootingStars() {
    const shootingStar = svg.append("g")
      .attr("class", "shooting-star")
      .style("pointer-events", "none");

    function launchStar() {
      // Random starting position (top or sides)
      const startSide = Math.random();
      let startX, startY, endX, endY;

      if (startSide < 0.5) {
        // Start from top
        startX = Math.random() * width;
        startY = -10;
        endX = startX + (Math.random() - 0.3) * 400;
        endY = Math.random() * height * 0.6 + 100;
      } else {
        // Start from sides
        startX = Math.random() > 0.5 ? -10 : width + 10;
        startY = Math.random() * height * 0.4;
        endX = startX + (startX < 0 ? 1 : -1) * (Math.random() * 300 + 200);
        endY = startY + Math.random() * 200 + 100;
      }

      const starLength = Math.random() * 40 + 30;
      const angle = Math.atan2(endY - startY, endX - startX);

      // Create the shooting star line
      const star = shootingStar.append("line")
        .attr("x1", startX)
        .attr("y1", startY)
        .attr("x2", startX - Math.cos(angle) * starLength)
        .attr("y2", startY - Math.sin(angle) * starLength)
        .attr("stroke", "url(#shooting-star-gradient)")
        .attr("stroke-width", Math.random() * 1.5 + 1)
        .attr("stroke-linecap", "round")
        .style("opacity", 0);

      // Animate
      star
        .transition()
        .duration(100)
        .style("opacity", 0.9)
        .transition()
        .duration(800 + Math.random() * 400)
        .ease(d3.easeQuadIn)
        .attr("x1", endX)
        .attr("y1", endY)
        .attr("x2", endX - Math.cos(angle) * starLength)
        .attr("y2", endY - Math.sin(angle) * starLength)
        .transition()
        .duration(200)
        .style("opacity", 0)
        .remove();

      // Schedule next shooting star (random interval 3-8 seconds)
      setTimeout(launchStar, Math.random() * 5000 + 3000);
    }

    // Create gradient for shooting stars
    const shootingStarGradient = svg.select("defs")
      .append("linearGradient")
      .attr("id", "shooting-star-gradient")
      .attr("gradientUnits", "userSpaceOnUse");

    shootingStarGradient.append("stop")
      .attr("offset", "0%")
      .attr("stop-color", "#FFFFFF")
      .attr("stop-opacity", 1);

    shootingStarGradient.append("stop")
      .attr("offset", "100%")
      .attr("stop-color", "#74B9FF")
      .attr("stop-opacity", 0);

    // Start launching shooting stars after a delay
    setTimeout(launchStar, 2000);
  }

  // Initialize shooting stars (skip if reduced motion preferred)
  if (!prefersReducedMotion) {
    addShootingStars();
  }

  // External zoom controls
  window.addEventListener('map:zoomIn', () => {
    const currentTransform = d3.zoomTransform(svg.node());
    svg.transition().duration(300)
      .call(zoomBehavior.scaleBy, 1.5);
  });

  window.addEventListener('map:zoomOut', () => {
    const currentTransform = d3.zoomTransform(svg.node());
    svg.transition().duration(300)
      .call(zoomBehavior.scaleBy, 0.67);
  });

  window.addEventListener('map:reset', reset);

  // Load and process data
  const loadAndProcessData = async () => {
    try {
      // Load data in parallel
      const [recognitionData, topoJSONdata] = await Promise.all([
        d3.json('data.json'),
        d3.json('https://unpkg.com/world-atlas@1.1.4/world/110m.json')
      ]);

      // Process country data
      countryData = recognitionData;

      // Load country name data
      const countryNameData = await d3.tsv('https://unpkg.com/world-atlas@1.1.4/world/110m.tsv');

      // Create lookup table for country names
      const nameById = countryNameData.reduce((acc, d) => {
        acc[d.iso_n3] = d.name;
        return acc;
      }, {});

      // Extract country features
      countries = topojson.feature(topoJSONdata, topoJSONdata.objects.countries);

      // Merge recognition data with geographical data
      // Create a map of ISO codes to country codes for flags
      // Map of ISO codes to country codes for flags

      const isoToCountryCode = {
        '004': 'af', '008': 'al', '012': 'dz', '024': 'ao', '032': 'ar', '036': 'au', '040': 'at',
        '031': 'az', '044': 'bs', '048': 'bh', '050': 'bd', '112': 'by', '056': 'be', '068': 'bo',
        '070': 'ba', '072': 'bw', '076': 'br', '100': 'bg', '124': 'ca', '152': 'cl', '156': 'cn',
        '170': 'co', '188': 'cr', '191': 'hr', '196': 'cy', '203': 'cz', '208': 'dk', '218': 'ec',
        '818': 'eg', '233': 'ee', '231': 'et', '246': 'fi', '250': 'fr', '276': 'de', '300': 'gr',
        '348': 'hu', '352': 'is', '356': 'in', '360': 'id', '364': 'ir', '368': 'iq', '372': 'ie',
        '376': 'il', '380': 'it', '392': 'jp', '400': 'jo', '398': 'kz', '404': 'ke', '410': 'kr',
        '414': 'kw', '428': 'lv', '422': 'lb', '434': 'ly', '440': 'lt', '442': 'lu', '458': 'my',
        '484': 'mx', '504': 'ma', '528': 'nl', '554': 'nz', '566': 'ng', '578': 'no', '586': 'pk',
        '591': 'pa', '604': 'pe', '608': 'ph', '616': 'pl', '620': 'pt', '634': 'qa', '642': 'ro',
        '643': 'ru', '682': 'sa', '688': 'rs', '702': 'sg', '703': 'sk', '705': 'si', '710': 'za',
        '724': 'es', '752': 'se', '756': 'ch', '760': 'sy', '764': 'th', '792': 'tr', '784': 'ae',
        '804': 'ua', '826': 'gb', '840': 'us', '858': 'uy', '862': 've', '704': 'vn'
      };

      countries.features.forEach(d => {
        // Add name to properties
        // Special handling for territories with shared ID (-99)
        // Distinguish by geographic location (centroid)
        if (d.id === '-99' || d.id === -99) {
          const centroid = d3.geoCentroid(d);
          // Kosovo is around [20.9, 42.6], N. Cyprus is around [33.5, 35.2]
          if (centroid[0] > 18 && centroid[0] < 23 && centroid[1] > 41 && centroid[1] < 44) {
            d.properties.name = 'Kosovo';
          } else if (centroid[0] > 32 && centroid[0] < 35 && centroid[1] > 34 && centroid[1] < 36) {
            d.properties.name = 'N. Cyprus';
          } else {
            d.properties.name = nameById[d.id] || `Unknown (${d.id})`;
          }
        } else {
          d.properties.name = nameById[d.id] || `Unknown (${d.id})`;
        }

        // Normalize country names to match data.json
        const nameNormalization = {
          'Macedonia': 'North Macedonia',
          'Czechia': 'Czech Republic'
        };
        if (nameNormalization[d.properties.name]) {
          d.properties.name = nameNormalization[d.properties.name];
        }

        // Direct approach using country name to ISO code mapping
        const countryNameToCode = {
          'Afghanistan': 'af', 'Albania': 'al', 'Algeria': 'dz', 'Angola': 'ao', 'Argentina': 'ar',
          'Armenia': 'am', 'Australia': 'au', 'Austria': 'at', 'Azerbaijan': 'az', 'Bahamas': 'bs',
          'Bahrain': 'bh', 'Bangladesh': 'bd', 'Belarus': 'by', 'Belgium': 'be', 'Belize': 'bz',
          'Benin': 'bj', 'Bhutan': 'bt', 'Bolivia': 'bo', 'Bosnia and Herzegovina': 'ba', 'Botswana': 'bw',
          'Brazil': 'br', 'Brunei': 'bn', 'Bulgaria': 'bg', 'Burkina Faso': 'bf', 'Burundi': 'bi',
          'Cambodia': 'kh', 'Cameroon': 'cm', 'Canada': 'ca', 'Central African Rep.': 'cf', 'Chad': 'td',
          'Chile': 'cl', 'China': 'cn', 'Colombia': 'co', 'Congo': 'cg', 'Costa Rica': 'cr',
          'Croatia': 'hr', 'Cuba': 'cu', 'Cyprus': 'cy', 'Czech Republic': 'cz', 'Dem. Rep. Congo': 'cd',
          'Denmark': 'dk', 'Djibouti': 'dj', 'Dominican Rep.': 'do', 'Ecuador': 'ec', 'Egypt': 'eg',
          'El Salvador': 'sv', 'Equatorial Guinea': 'gq', 'Eritrea': 'er', 'Estonia': 'ee',
          'Ethiopia': 'et', 'Fiji': 'fj', 'Finland': 'fi', 'France': 'fr', 'Gabon': 'ga',
          'Gambia': 'gm', 'Georgia': 'ge', 'Germany': 'de', 'Ghana': 'gh', 'Greece': 'gr',
          'Greenland': 'gl', 'Guatemala': 'gt', 'Guinea': 'gn', 'Guinea-Bissau': 'gw', 'Guyana': 'gy',
          'Haiti': 'ht', 'Honduras': 'hn', 'Hungary': 'hu', 'Iceland': 'is', 'India': 'in',
          'Indonesia': 'id', 'Iran': 'ir', 'Iraq': 'iq', 'Ireland': 'ie', 'Israel': 'il',
          'Italy': 'it', 'Ivory Coast': 'ci', 'Jamaica': 'jm', 'Japan': 'jp', 'Jordan': 'jo',
          'Kazakhstan': 'kz', 'Kenya': 'ke', 'Kosovo': 'xk', 'Kuwait': 'kw', 'Kyrgyzstan': 'kg',
          'Laos': 'la', 'Latvia': 'lv', 'Lebanon': 'lb', 'Lesotho': 'ls', 'Liberia': 'lr',
          'Libya': 'ly', 'Lithuania': 'lt', 'Luxembourg': 'lu', 'North Macedonia': 'mk', 'Madagascar': 'mg',
          'Malawi': 'mw', 'Malaysia': 'my', 'Mali': 'ml', 'Mauritania': 'mr', 'Mexico': 'mx',
          'Moldova': 'md', 'Mongolia': 'mn', 'Montenegro': 'me', 'Morocco': 'ma', 'Mozambique': 'mz',
          'Myanmar': 'mm', 'Namibia': 'na', 'Nepal': 'np', 'Netherlands': 'nl', 'New Zealand': 'nz',
          'Nicaragua': 'ni', 'Niger': 'ne', 'Nigeria': 'ng', 'North Korea': 'kp', 'Norway': 'no',
          'Oman': 'om', 'Pakistan': 'pk', 'Palestine': 'ps', 'Panama': 'pa', 'Papua New Guinea': 'pg',
          'Paraguay': 'py', 'Peru': 'pe', 'Philippines': 'ph', 'Poland': 'pl', 'Portugal': 'pt',
          'Qatar': 'qa', 'Romania': 'ro', 'Russia': 'ru', 'Rwanda': 'rw', 'S. Sudan': 'ss',
          'Saudi Arabia': 'sa', 'Senegal': 'sn', 'Serbia': 'rs', 'Sierra Leone': 'sl', 'Slovakia': 'sk',
          'Slovenia': 'si', 'Somalia': 'so', 'South Africa': 'za', 'South Korea': 'kr', 'Spain': 'es',
          'Sri Lanka': 'lk', 'Sudan': 'sd', 'Suriname': 'sr', 'Sweden': 'se', 'Switzerland': 'ch',
          'Syria': 'sy', 'Taiwan': 'tw', 'Tajikistan': 'tj', 'Tanzania': 'tz', 'Thailand': 'th',
          'Togo': 'tg', 'Trinidad and Tobago': 'tt', 'Tunisia': 'tn', 'Turkey': 'tr', 'Turkmenistan': 'tm',
          'Uganda': 'ug', 'Ukraine': 'ua', 'United Arab Emirates': 'ae', 'United Kingdom': 'gb',
          'United States of America': 'us', 'United States': 'us', 'Uruguay': 'uy', 'Uzbekistan': 'uz',
          'Venezuela': 've', 'Vietnam': 'vn', 'W. Sahara': 'eh', 'Yemen': 'ye', 'Zambia': 'zm', 'Zimbabwe': 'zw'
        };

        // Get country code directly from name as primary method
        const countryCodeFromName = countryNameToCode[d.properties.name];

        // Fallback to ISO codes if needed
        const isoCode = String(d.id).padStart(3, '0');
        const countryCodeFromISO = isoToCountryCode[isoCode];

        // Use the name-based mapping as primary, ISO as fallback
        const derivedCountryCode = countryCodeFromName || countryCodeFromISO;

        // Find this country in our dataset by name
        const countryName = d.properties.name;
        const countryRecognitionData = recognitionData[countryName];

        if (countryRecognitionData) {
          d.properties.member_of = countryRecognitionData?.member_of || [];
          // Use country code from dataset OR from our derived mapping as fallback
          d.properties.country_code = countryRecognitionData?.country_code || derivedCountryCode || "";

          const recognitionDetails = countryRecognitionData?.recognitions?.[0] || {};
          d.properties.date_of_recognition = recognitionDetails.date_of_recognition || "N/A";
          d.properties.does_recognise = recognitionDetails.does_recognise || false;
          d.properties.nth_country_to_recognize = recognitionDetails.nth_country_to_recognize || "N/A";

          // Store the full recognition data for historical sources
          d.properties.recognitionData = recognitionDetails;

          // Add unique ID for search functionality
          d.properties.id = d.id || String(Math.random()).slice(2);
        } else {
          // Default values if country not found in our dataset
          d.properties.member_of = [];
          // IMPORTANT: Still use our derived mapping for flag codes
          d.properties.country_code = derivedCountryCode || "";
          d.properties.date_of_recognition = "N/A";
          d.properties.does_recognise = false;
          d.properties.nth_country_to_recognize = "N/A";

          // Add unique ID for search functionality
          d.properties.id = d.id || String(Math.random()).slice(2);
          d.properties.recognitionData = {};
        }

      });

      // Count stats from data.json (source of truth)
      // Recognizes: all countries in data.json with does_recognise: true
      // Not recognizes: all countries on the map that don't recognize
      Object.values(recognitionData).forEach(countryData => {
        if (countryData.recognitions?.[0]?.does_recognise) {
          stats.recognizes++;
        }
      });

      // Count non-recognizers from the map (countries not in data.json OR with does_recognise: false)
      countries.features.forEach(d => {
        if (!d.properties.does_recognise && d.properties.name !== 'Kosovo') {
          stats.notRecognizes++;
        }
      });

      // Update stats display with animated counters
      const recognizesEl = document.getElementById("recognizes-count");
      const notRecognizesEl = document.getElementById("not-recognizes-count");

      // Delay animation slightly for visual effect
      setTimeout(() => {
        animateCounter(recognizesEl, stats.recognizes, 2000);
      }, 500);

      setTimeout(() => {
        animateCounter(notRecognizesEl, stats.notRecognizes, 2000);
      }, 700);

      // Draw the map with a nice transition
      renderMap();

      // Initialize timeline with recognition data
      initializeTimeline(recognitionData);

      // Create UI particles
      createUIParticles('title-particles', 10);

      allCountries = countries.features.slice(); // Store all country data for search

      return countries;
    } catch (error) {
      console.error("Error loading data:", error);
    }
  };

  // Render the map and all its elements
  function renderMap() {
    // Create a glow filter for the globe
    const defs = svg.append("defs");

    // Glow filter for the globe
    const glowFilter = defs.append("filter")
      .attr("id", "glow")
      .attr("x", "-50%")
      .attr("y", "-50%")
      .attr("width", "200%")
      .attr("height", "200%");

    glowFilter.append("feGaussianBlur")
      .attr("stdDeviation", "10")
      .attr("result", "coloredBlur");

    const glowMerge = glowFilter.append("feMerge");
    glowMerge.append("feMergeNode")
      .attr("in", "coloredBlur");
    glowMerge.append("feMergeNode")
      .attr("in", "SourceGraphic");

    // Create the globe sphere with atmosphere effect
    sphere = g.append("path")
      .datum({type: "Sphere"})
      .attr("class", "sphere")
      .attr("d", path)
      .attr("fill", colors.ocean)
      .attr("fill-opacity", 1)
      .attr("stroke", "rgba(180, 230, 255, 0.4)")
      .attr("stroke-width", 1.5)
      .attr("filter", "url(#glow)");

    // Add second atmosphere layer for depth
    atmosphere = g.append("path")
      .datum({type: "Sphere"})
      .attr("class", "atmosphere")
      .attr("d", path)
      .attr("fill", "none")
      .attr("stroke", "rgba(180, 230, 255, 0.1)")
      .attr("stroke-width", 15)
      .attr("stroke-opacity", 0.4);

    // Create graticule with finer lines for a more detailed look
    const graticuleGenerator = d3.geoGraticule()
      .step([15, 15]); // Grid lines every 15 degrees

    // Draw graticule lines and store reference for zoom updates
    graticule = g.append("path")
      .datum(graticuleGenerator)
      .attr("class", "graticule")
      .attr("d", path)
      .attr("fill", "none")
      .attr("stroke", colors.graticule)
      .attr("stroke-width", 0.5)
      .attr("stroke-opacity", 0.3);

    // Create background stars with twinkling animation (optimized)
    // Reduce star count on mobile for better performance
    const isMobile = window.innerWidth < 768;
    const starsCount = isMobile ? 50 : 100;
    const stars = [];
    const twinkleClasses = ['twinkle-slow', 'twinkle-fast', ''];

    for (let i = 0; i < starsCount; i++) {
      const size = Math.random() * 1.5 + 0.5;
      const shouldTwinkle = Math.random() > 0.6; // Only 40% of stars twinkle
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: size,
        opacity: Math.random() * 0.6 + 0.3,
        twinkle: shouldTwinkle ? twinkleClasses[Math.floor(Math.random() * 2)] : '',
        delay: Math.random() * 5
      });
    }

    // Add stars to background - insert before globe group so they render behind it
    const starsGroup = svg.insert("g", "g")
      .attr("class", "stars-background");

    starsGroup.selectAll(".star")
      .data(stars)
      .enter()
      .append("circle")
      .attr("class", d => `star ${d.twinkle}`)
      .attr("cx", d => d.x)
      .attr("cy", d => d.y)
      .attr("r", d => d.size)
      .attr("fill", d => {
        // Some stars have slight color tints
        const tints = ['#FFFFFF', '#FFE4C4', '#E6E6FA', '#F0F8FF'];
        return tints[Math.floor(Math.random() * tints.length)];
      })
      .attr("opacity", d => d.opacity)
      .attr("pointer-events", "none")
      .style("animation-delay", d => `${d.delay}s`)
      .style("animation-duration", d => `${2 + Math.random() * 3}s`);

    // Instead of adding a Kosovo dot, we'll color Kosovo's territory separately
    // Kosovo's territory will be properly handled with the country polygons

    // Helper function to get country fill (gradient or solid)
    function getCountryFill(d, useGradient = true) {
      if (d.properties.name === "Kosovo") {
        return useGradient ? "url(#kosovo-gradient)" : colors.kosovoTerritory;
      }
      if (d.properties.does_recognise) {
        return useGradient ? "url(#recognizes-gradient)" : colors.recognizes;
      }
      return useGradient ? "url(#not-recognizes-gradient)" : colors.notRecognizes;
    }

    // Draw countries with enhanced 3D effect using gradients
    countryPaths = g.selectAll("path.country")
      .data(countries.features)
      .enter().append("path")
      .attr("d", path)
      .attr("class", d => {
        // Add special class for Kosovo territory
        if (d.properties.name === "Kosovo") {
          return "country kosovo-territory";
        }
        return "country";
      })
      .attr("fill", d => getCountryFill(d, true))
      .attr("stroke", colors.border)
      .attr("stroke-width", 0.3)
      .attr("stroke-opacity", 0.8)
      .style("opacity", 1) // Make countries visible
      .on("click", function(event, d) {
        event.stopPropagation();

        // Stop any ongoing animations and transitions
        stopAutoRotation();
        svg.interrupt();
        d3.interrupt(svg.node());

        // Clear any timeline selection when clicking a specific country
        if (timelineSelection) {
          timelineSelection = null;
          document.querySelectorAll('.timeline-marker.highlighted').forEach(m => {
            m.classList.remove('highlighted');
          });
        }

        // If we're already on this country, just return
        if (selectedCountry === d) return;

        // Update selection
        selectedCountry = d;

        // Visual feedback - reset all countries first using gradients
        d3.selectAll(".country").attr("fill", d => {
          if (d.properties.name === "Kosovo") {
            return "url(#kosovo-gradient)";
          }
          return d.properties.does_recognise ? "url(#recognizes-gradient)" : "url(#not-recognizes-gradient)";
        });

        // Highlight selected with a smooth transition
        d3.select(this)
          .transition()
          .duration(300)
          .attr("fill", "url(#selected-gradient)")
          .attr("stroke-width", 0.8)
          .attr("stroke-opacity", 1);

        // Create connection line for selected country (if it recognizes Kosovo)
        // Otherwise remove any existing connection lines
        if (d.properties.does_recognise && d.properties.name !== "Kosovo") {
          createConnectionLine(d);
        } else {
          svg.selectAll('.connection-line').remove();
        }

        // First show the modal for immediate feedback
        showModal(d);

        // Then start the zoom animation with a slight delay
        // This ensures the UI updates are visible before the animation starts
        setTimeout(() => {
          zoomToCountry(d);
        }, 50);
      })
      .on("mouseover", function(event, d) {
        // Skip if this is the selected country
        if (selectedCountry === d) return;

        // Track hovered country for connection line updates during rotation
        // (but not if timeline selection is active or country is selected - those take priority)
        if (!timelineSelection && !selectedCountry) {
          hoveredCountry = d;
        }

        d3.select(this)
          .attr("fill", "url(#hover-gradient)")
          .attr("stroke-width", 0.8)
          .attr("stroke-opacity", 1)
          .raise(); // Bring to front

        // Create connection line to Kosovo for recognizing countries
        // Skip if timeline selection is active or a country is already selected
        if (!timelineSelection && !selectedCountry && d.properties.does_recognise && d.properties.name !== "Kosovo") {
          createConnectionLine(d);
        }

        // Display tooltip
        showTooltip(event, d);
      })
      .on("mousemove", function(event, d) {
        // Update tooltip position
        if (tooltip.style("visibility") === "visible") {
          tooltip
            .style("top", (event.pageY - 10) + "px")
            .style("left", (event.pageX + 10) + "px");
        }
      })
      .on("mouseout", function(event, d) {
        // Clear hovered country tracking
        hoveredCountry = null;

        // Check if this is the selected country
        const isSelected = selectedCountry === d;

        // Only remove connection lines if no country is selected
        // (keep the line for the selected country)
        if (!selectedCountry && !timelineSelection) {
          svg.selectAll('.connection-line').remove();
        }

        if (!isSelected) {
          d3.select(this)
            .attr("fill", getCountryFill(d, true))
            .attr("stroke-width", 0.25)
            .attr("stroke-opacity", 0.6);
        }

        hideTooltip();
      });

    // Create Kosovo location indicator (beacon style)
    // Using overlayGroup ensures it's always rendered on top of countries
    kosovoIndicator = overlayGroup.append("g")
      .attr("class", "kosovo-indicator")
      .style("pointer-events", "none")
      .style("opacity", 0);

    // Expanding ring at base (radar pulse effect)
    kosovoIndicator.append("circle")
      .attr("class", "kosovo-indicator-ring")
      .attr("cx", 0)
      .attr("cy", 0)
      .attr("r", 6)
      .attr("fill", "none")
      .attr("stroke", "#74B9FF")
      .attr("stroke-width", 2);

    // Outer glow beam (wide, faint)
    kosovoIndicator.append("line")
      .attr("class", "kosovo-indicator-beam-glow")
      .attr("x1", 0)
      .attr("y1", -6)
      .attr("x2", 0)
      .attr("y2", -70)
      .attr("stroke", "#74B9FF")
      .attr("stroke-width", 8)
      .attr("stroke-linecap", "round")
      .attr("opacity", 0.3);

    // Main beam (bright core)
    kosovoIndicator.append("line")
      .attr("class", "kosovo-indicator-beam")
      .attr("x1", 0)
      .attr("y1", -6)
      .attr("x2", 0)
      .attr("y2", -70)
      .attr("stroke", "#74B9FF")
      .attr("stroke-width", 4)
      .attr("stroke-linecap", "round");

    // Inner bright core
    kosovoIndicator.append("line")
      .attr("class", "kosovo-indicator-beam-core")
      .attr("x1", 0)
      .attr("y1", -6)
      .attr("x2", 0)
      .attr("y2", -70)
      .attr("stroke", "#fff")
      .attr("stroke-width", 1.5)
      .attr("stroke-linecap", "round")
      .attr("opacity", 0.8);

    // Glowing dot at base
    kosovoIndicator.append("circle")
      .attr("class", "kosovo-indicator-dot")
      .attr("cx", 0)
      .attr("cy", 0)
      .attr("r", 7)
      .attr("fill", "#74B9FF");

    // Bright center of dot
    kosovoIndicator.append("circle")
      .attr("class", "kosovo-indicator-dot-center")
      .attr("cx", 0)
      .attr("cy", 0)
      .attr("r", 3)
      .attr("fill", "#fff");

    // Label
    kosovoIndicator.append("text")
      .attr("class", "kosovo-indicator-label")
      .attr("x", 0)
      .attr("y", -80)
      .attr("text-anchor", "middle")
      .attr("fill", "#fff")
      .attr("font-size", "14px")
      .attr("font-weight", "700")
      .attr("font-family", "Inter, sans-serif")
      .text("Kosovo");

    // Initial update
    updateKosovoIndicator();

    // Skip country entrance animation for better performance
  }

  // Enhanced tooltip with detailed stats including flags for all countries
  const tooltip = d3.select("#tooltip");

  function showTooltip(event, d) {
    const status = d.properties.does_recognise ?
      "Recognizes Kosovo" :
      "Does not recognize Kosovo";

    // Always show country flag (for both recognizing and non-recognizing countries)
    // By this point all countries should have country codes from the mapping
    const countryCode = d.properties.country_code?.toLowerCase();

    // Use local flag images instead of external service
    // Added onerror handler to hide broken flag images gracefully
    const flagHTML = countryCode ?
      `<img src="flags/${countryCode}.png"
            style="width:24px;height:18px;margin-right:5px;vertical-align:middle;"
            onerror="this.style.display='none'"
            alt="${d.properties.name} flag"> ` : '';

    // Format recognition date
    const formattedDate = d.properties.date_of_recognition !== "N/A" ?
      formatDate(d.properties.date_of_recognition) : "N/A";

    // Create tooltip content with recognition statistics
    let tooltipContent = `
      <div class="tooltip-header">
        ${flagHTML}${d.properties.name}
        <span class="tooltip-status ${d.properties.does_recognise ? 'recognizes' : 'not-recognizes'}">
          ${d.properties.does_recognise ? 'Recognizes' : 'Does not'}
        </span>
      </div>
    `;

    // Add details section if it recognizes Kosovo
    if (d.properties.does_recognise && d.properties.date_of_recognition !== "N/A") {
      tooltipContent += `
        <div class="tooltip-data">
          <div class="tooltip-stat">
            <span class="tooltip-label">Recognition Date:</span>
            <span class="tooltip-value">${formattedDate}</span>
          </div>
          <div class="tooltip-stat">
            <span class="tooltip-label">Order:</span>
            <span class="tooltip-value">${ordinal(d.properties.nth_country_to_recognize)}</span>
          </div>
        </div>
      `;
    }

    // Add membership info if available
    if (d.properties.member_of && d.properties.member_of.length > 0) {
      tooltipContent += `
        <div class="tooltip-stat" style="margin-top:8px;">
          <span class="tooltip-label">Member of:</span>
          <span class="tooltip-value">${d.properties.member_of.join(', ')}</span>
        </div>
      `;
    }

    // Add hint about historical information if available
    if (d.properties.recognitionData?.historical_source) {
      tooltipContent += `
        <div class="tooltip-stat" style="margin-top:8px; font-style:italic; opacity:0.8;">
          Click for historical context
        </div>
      `;
    }

    tooltip.html(tooltipContent)
      .style("top", (event.pageY - 10) + "px")
      .style("left", (event.pageX + 10) + "px")
      .style("visibility", "visible")
      .style("opacity", 1)
      .style("transform", "translateY(0)")
      .classed("visible", true);
  }

  function hideTooltip() {
    tooltip
      .style("opacity", 0)
      .style("transform", "translateY(10px)")
      .classed("visible", false);

    // Hide after transition
    setTimeout(() => {
      if (!tooltip.classed("visible")) {
        tooltip.style("visibility", "hidden");
      }
    }, 200);
  }

  // Enhanced modal with additional details including historical sources
  function showModal(countryData) {
    const modal = document.getElementById("modal");

    // Always get country code for flag (for both recognizing and non-recognizing countries)
    // By now all countries should have country codes from our mapping
    const countryCode = countryData.properties.country_code?.toLowerCase() || "";
    const flagUrl = countryCode ?
      `flags/${countryCode}.png` :
      "flags/placeholder.png";

    // Get country membership information
    const groupBadges = (countryData.properties.member_of || [])
      .map(group => `
        <div class="group-item">
          <div class="group-badge">${group}</div>
          <div class="group-name">${groupNames[group] || group}</div>
        </div>
      `)
      .join("");

    // Get historical source information if available
    const recognitionData = countryData.properties.recognitionData || {};
    const historicalSource = recognitionData.historical_source || "";
    const sourceUrl = recognitionData.source_url || "";

    // Format recognition details
    let recognitionContent = "";
    let historicalContent = "";

    // Add historical source section if available
    if (historicalSource) {
      historicalContent = `
        <div class="historical-source">
          <div class="source-title">Historical Context</div>
          <p>${historicalSource}</p>
          ${sourceUrl ? `<a href="${sourceUrl}" target="_blank" class="source-link">View Source</a>` : ''}
        </div>
      `;
    }

    if (countryData.properties.does_recognise) {
      recognitionContent = `
        <div class="recognition-details">
          <div class="recognition-title">Recognition Details</div>

          <div class="detail">
            <div class="detail-icon">📅</div>
            <div>
              <span class="detail-label">Recognized on:</span>
              <span class="detail-value highlight">${formatDate(countryData.properties.date_of_recognition)}</span>
            </div>
          </div>

          <div class="detail">
            <div class="detail-icon">#</div>
            <div>
              <span class="detail-label">Order:</span>
              <span class="detail-value">${ordinal(countryData.properties.nth_country_to_recognize)} country to recognize Kosovo</span>
            </div>
          </div>

          ${historicalContent}
        </div>
      `;
    } else {
      recognitionContent = `
        <div class="no-recognition">
          <div class="recognition-title">No Diplomatic Recognition</div>
          <div>This country does not officially recognize Kosovo as an independent state.</div>
          ${historicalContent}
        </div>
      `;
    }

    // Set modal header content
    modal.querySelector(".country-name").textContent = countryData.properties.name;

    modal.querySelector(".recognition-status").className =
      `recognition-status ${countryData.properties.does_recognise ? 'recognizes' : 'not-recognizes'}`;

    modal.querySelector(".recognition-status").textContent =
      countryData.properties.does_recognise ? 'Recognizes Kosovo' : 'Does not recognize Kosovo';

    // Set flag (reset display in case previous flag had error)
    const flagImg = modal.querySelector(".modal-flag");
    flagImg.style.display = "";
    flagImg.src = flagUrl;
    flagImg.alt = `${countryData.properties.name} flag`;

    // Set modal body content
    modal.querySelector(".modal-body").innerHTML = `
      ${recognitionContent}

      <div class="memberships">
        <div class="memberships-title">International Group Memberships</div>
        <div class="group-badges">
          ${groupBadges || "<em>No group memberships recorded</em>"}
        </div>
      </div>
    `;

    // Show the modal with a nice animation
    modal.classList.add("show");

    // Hide the rotation indicator when modal is open
    const indicator = document.getElementById('hidden-countries-indicator');
    if (indicator) indicator.style.display = 'none';

    // Highlight the timeline marker for this country's recognition year
    highlightTimelineMarker(countryData.properties.date_of_recognition);
  }

  // Highlight the timeline marker for a given recognition date
  function highlightTimelineMarker(dateString) {
    // Clear any previously highlighted markers
    document.querySelectorAll('.timeline-marker.highlighted').forEach(m => {
      m.classList.remove('highlighted');
    });

    if (!dateString || dateString === "N/A") return;

    // Extract the year from the date string (format: "2008-02-17")
    const year = new Date(dateString).getFullYear();
    if (isNaN(year)) return;

    // Find and highlight the marker for this year
    const marker = document.querySelector(`.timeline-marker[data-year="${year}"]`);
    if (marker) {
      marker.classList.add('highlighted');
    }
  }

  // Format date properly
  function formatDate(dateString) {
    if (!dateString || dateString === "N/A") return "N/A";

    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  // Format number as ordinal (1st, 2nd, 3rd, 4th, etc.)
  function ordinal(n) {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  // Hide modal and reset selection with zoom out
  window.hideModal = function() {
    const modal = document.getElementById("modal");
    modal.classList.remove("show");

    // Clear highlighted timeline marker
    document.querySelectorAll('.timeline-marker.highlighted').forEach(m => {
      m.classList.remove('highlighted');
    });

    // Reset country colors
    if (selectedCountry) {
      d3.selectAll(".country")
        .classed("selected-country", false)
        .classed("hovered-country", false)
        .transition()
        .duration(300)
        .attr("fill", d => {
          if (d.properties.name === "Kosovo") {
            return "url(#kosovo-gradient)";
          }
          return d.properties.does_recognise ? "url(#recognizes-gradient)" : "url(#not-recognizes-gradient)";
        });

      svg.selectAll('.connection-line').remove();
      selectedCountry = null;
    }

    // Zoom out to default view
    svg.transition()
      .duration(600)
      .ease(d3.easeCubicOut)
      .call(zoomBehavior.transform, d3.zoomIdentity)
      .on("end", () => {
        currentZoom = 1;
        const baseScale = baseProjectionScale || projection.scale();
        projection.scale(baseScale * currentZoom);
        redrawGlobePaths();
        applyStrokeScaling(currentZoom);
        scheduleAutoRotation(1000);
      });
  };

  // Handle keyboard navigation for globe and timeline
  document.addEventListener('keydown', function(event) {
    const key = event.key;
    const activeElement = document.activeElement;
    const isInputFocused = activeElement.tagName === 'INPUT' || activeElement.tagName === 'TEXTAREA';

    // Don't handle keyboard when typing in search
    if (isInputFocused) return;

    // Escape - reset view
    if (key === 'Escape') {
      if (timelineSelection) {
        clearTimelineSelection();
      }
      reset();
      return;
    }

    // Arrow keys - rotate globe
    const rotationStep = 5; // degrees per keypress
    if (key === 'ArrowLeft') {
      event.preventDefault();
      stopAutoRotation();
      cancelInertia();
      currentRotation[0] -= rotationStep;
      applyRotation();
      scheduleAutoRotation();
    } else if (key === 'ArrowRight') {
      event.preventDefault();
      stopAutoRotation();
      cancelInertia();
      currentRotation[0] += rotationStep;
      applyRotation();
      scheduleAutoRotation();
    } else if (key === 'ArrowUp') {
      event.preventDefault();
      stopAutoRotation();
      cancelInertia();
      currentRotation[1] = Math.max(-80, currentRotation[1] - rotationStep);
      applyRotation();
      scheduleAutoRotation();
    } else if (key === 'ArrowDown') {
      event.preventDefault();
      stopAutoRotation();
      cancelInertia();
      currentRotation[1] = Math.min(80, currentRotation[1] + rotationStep);
      applyRotation();
      scheduleAutoRotation();
    }

    // +/= key - zoom in, -/_ key - zoom out
    if (key === '+' || key === '=') {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('map:zoomIn'));
    } else if (key === '-' || key === '_') {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('map:zoomOut'));
    }

    // Space bar - toggle timeline play/pause
    if (key === ' ' && !isInputFocused) {
      event.preventDefault();
      toggleTimelinePlay();
    }

    // [ and ] keys - navigate timeline years
    if (key === '[' || key === ']') {
      event.preventDefault();
      if (recognitionTimeline.length === 0) return;

      // Find current year index
      let currentIndex = timelineSelection
        ? recognitionTimeline.findIndex(t => t.year === timelineSelection.year)
        : -1;

      if (key === '[') {
        // Previous year
        currentIndex = currentIndex <= 0 ? recognitionTimeline.length - 1 : currentIndex - 1;
      } else {
        // Next year
        currentIndex = currentIndex >= recognitionTimeline.length - 1 ? 0 : currentIndex + 1;
      }

      const entry = recognitionTimeline[currentIndex];
      highlightYearRecognitions(entry.year, entry.countries);
    }
  });

  // Throttle helper function
  function throttle(func, limit) {
    let inThrottle;
    return function(...args) {
      if (!inThrottle) {
        func.apply(this, args);
        inThrottle = true;
        setTimeout(() => inThrottle = false, limit);
      }
    };
  }

  // Handle window resizing (throttled for performance)
  const handleResize = throttle(function() {
    const newWidth = window.innerWidth;
    const newHeight = window.innerHeight;
    const oldWidth = parseFloat(svg.attr('width')) || width;
    const oldHeight = parseFloat(svg.attr('height')) || height;

    // Update SVG dimensions
    svg.attr('width', newWidth)
       .attr('height', newHeight)
       .attr('viewBox', `0 0 ${newWidth} ${newHeight}`);

    // Update background rect
    svg.select('rect').attr('width', newWidth).attr('height', newHeight);

    // Scale star positions proportionally
    svg.selectAll('.star')
      .attr('cx', function() {
        const oldX = parseFloat(d3.select(this).attr('cx'));
        return (oldX / oldWidth) * newWidth;
      })
      .attr('cy', function() {
        const oldY = parseFloat(d3.select(this).attr('cy'));
        return (oldY / oldHeight) * newHeight;
      });

    // Update projection
    baseProjectionScale = Math.min(newWidth, newHeight) / 3.2;
    const baseScale = baseProjectionScale || projection.scale();
    projection
      .translate([newWidth / 2, newHeight / 2])
      .scale(baseScale * currentZoom);

    // Update paths
    path.projection(projection);
    g.selectAll('path').attr('d', path);
    applyStrokeScaling(currentZoom);
  }, 150);

  window.addEventListener('resize', handleResize);

  // Handle iOS Safari dynamic viewport changes (address bar show/hide)
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleResize);
  }

  // Initialize search functionality
  function initializeSearch() {
    const searchInput = document.getElementById('country-search');
    const searchResults = document.getElementById('search-results');
    let selectedIndex = -1;

    // Event listener for input changes
    searchInput.addEventListener('input', function() {
      const searchTerm = this.value.trim().toLowerCase();
      selectedIndex = -1; // Reset selection on new search

      if (searchTerm.length < 2) {
        searchResults.classList.remove('visible');
        return;
      }

      // Filter countries based on search term
      const matchedCountries = allCountries.filter(country =>
        country.properties.name.toLowerCase().includes(searchTerm)
      );

      // Sort results: exact matches first, then alphabetically
      matchedCountries.sort((a, b) => {
        const aExact = a.properties.name.toLowerCase() === searchTerm;
        const bExact = b.properties.name.toLowerCase() === searchTerm;

        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;

        return a.properties.name.localeCompare(b.properties.name);
      });

      // Limit to top 10 results for performance
      const topResults = matchedCountries.slice(0, 10);

      // Display results
      if (topResults.length > 0) {
        searchResults.innerHTML = topResults.map(country => `
          <div class="search-result-item ${country.properties.does_recognise ? 'recognizes' : 'not-recognizes'}"
               data-country-id="${country.properties.id}">
            ${country.properties.name}
          </div>
        `).join('');

        searchResults.classList.add('visible');

        // Add click event listeners to results
        document.querySelectorAll('.search-result-item').forEach(item => {
          item.addEventListener('click', function() {
            const countryId = this.getAttribute('data-country-id');
            const selectedCountryData = allCountries.find(c => c.properties.id === countryId);

            if (selectedCountryData) {
              selectCountry(selectedCountryData);
              searchResults.classList.remove('visible');
              searchInput.value = '';
            }
          });
        });
      } else {
        searchResults.innerHTML = '<div class="search-result-item">No countries found</div>';
        searchResults.classList.add('visible');
      }
    });

    // Keyboard navigation for search results
    searchInput.addEventListener('keydown', function(event) {
      const resultItems = document.querySelectorAll('.search-result-item');
      const itemCount = resultItems.length;

      if (!searchResults.classList.contains('visible') || itemCount === 0) {
        return;
      }

      // Handle arrow keys
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        selectedIndex = (selectedIndex + 1) % itemCount;
        updateSelectedResult(resultItems, selectedIndex);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        selectedIndex = (selectedIndex - 1 + itemCount) % itemCount;
        updateSelectedResult(resultItems, selectedIndex);
      } else if (event.key === 'Enter' && selectedIndex >= 0) {
        event.preventDefault();
        const selectedItem = resultItems[selectedIndex];
        const countryId = selectedItem.getAttribute('data-country-id');
        const selectedCountryData = allCountries.find(c => c.properties.id === countryId);

        if (selectedCountryData) {
          selectCountry(selectedCountryData);
          searchResults.classList.remove('visible');
          searchInput.value = '';
          selectedIndex = -1;
        }
      }
    });

    // Helper function to update selected result
    function updateSelectedResult(items, index) {
      items.forEach((item, i) => {
        if (i === index) {
          item.classList.add('selected');
          // Ensure the selected item is visible in the scrollable container
          item.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        } else {
          item.classList.remove('selected');
        }
      });
    }

    // Close search results when clicking outside
    document.addEventListener('click', function(event) {
      if (!searchInput.contains(event.target) && !searchResults.contains(event.target)) {
        searchResults.classList.remove('visible');
        selectedIndex = -1;
      }
    });

    // Close search results when pressing Escape
    document.addEventListener('keydown', function(event) {
      if (event.key === 'Escape') {
        searchResults.classList.remove('visible');
        selectedIndex = -1;
      }
    });
  }

  // Function to select a country programmatically
  function selectCountry(countryData) {
    // Update selected country
    selectedCountry = countryData;

    // Reset all country colors using gradients
    d3.selectAll(".country").attr("fill", d => {
      if (d.properties.name === "Kosovo") {
        return "url(#kosovo-gradient)";
      }
      return d.properties.does_recognise ? "url(#recognizes-gradient)" : "url(#not-recognizes-gradient)";
    });

    // Find and highlight the selected country's path
    d3.selectAll(".country")
      .filter(d => d.properties.id === countryData.properties.id)
      .attr("fill", "url(#selected-gradient)");

    // Zoom to the country
    zoomToCountry(countryData);

    // Show the modal with country details
    showModal(countryData);
  }

  // Initialize the visualization
  loadAndProcessData().then(() => {
    // Initialize search functionality after data is loaded
    initializeSearch();

    // Start auto-rotation after 1.5 seconds
    setTimeout(() => {
      startAutoRotation();
    }, 1500);
  });
});
