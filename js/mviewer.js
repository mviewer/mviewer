/*
 *
 * This file is part of mviewer
 *
 * mviewer is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with mviewer.  If not, see <http://www.gnu.org/licenses/>.
 */

mviewer = (function () {
  /*
   * Private
   */

  proj4.defs(
    "EPSG:2154",
    `+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs`
  );

  ol.proj.proj4.register(proj4);

  /**
   * Property: _proxy
   * Ajax proxy to use for crossdomain requests
   * It could be georchestra security-proxy
   */

  var _proxy = "";

  var _bsize = ""; /* bootstrap size */

  var _mediaSize = "";

  var _geolocation;

  var _sourceGeolocation;

  var _events = {
    _confLoaded: false,
    _overLayersLoaded: 0,
    _overLayersTotal: 0,
    overLayersLoadedListener: function (val) {},
    set overLayersLoaded(val) {
      this._overLayersLoaded = val;
      this.overLayersLoadedListener(val);
    },
    get overLayersLoaded() {
      return this._overLayersLoaded;
    },
    set overLayersTotal(val) {
      this._overLayersTotal = val;
    },
    get overLayersTotal() {
      return this._overLayersTotal;
    },
    confLoadedListener: function (val) {},
    set confLoaded(val) {
      this._confLoaded = val;
      this.confLoadedListener(val);
    },
    get confLoaded() {
      return this._confLoaded;
    },
    registerOverLayersLoadedListener: function (listener) {
      this.overLayersLoadedListener = listener;
    },
    registerConfLoadedListener: function (listener) {
      this.confLoadedListener = listener;
    },
  };

  _events.registerOverLayersLoadedListener(function (val) {
    if (val === _events.overLayersTotal && _events.confLoaded === true) {
      document.dispatchEvent(new CustomEvent("layersLoaded"));
    }
  });

  _events.registerConfLoadedListener(function (val) {
    if (_events.overLayersLoaded === _events.overLayersTotal && val === true) {
      document.dispatchEvent(new CustomEvent("layersLoaded"));
    }
  });

  var _overLayersReady = function () {
    mviewer.init();
    _applyPermalink();
    _applyUrlParameters();
    //Get backgroundlayer value if exists
    if (API.lb && _backgroundLayers.find((n) => n.get("blid") === API.lb)) {
      mviewer.setBaseLayer(API.lb);
    } else {
      mviewer.setBaseLayer(configuration.getDefaultBaseLayer());
    }
    _showCheckedLayers();
    _runPendingPermalinkQuery();
  };

  var _applyUrlParameters = function () {
    const c = configuration.getConfiguration();
    if (c.urlparams && c.urlparams.qtype && API.q && API.qtype) {
      mviewer.urlParams.requestService();
    }
  };

  var _applyPermalink = function () {
    let center = null;
    let queryRequested = false;
    //Get  x, y & z url parameters if exists
    if (API.x && API.y && API.z) {
      center = [parseFloat(API.x), parseFloat(API.y)];
      var zoom = parseInt(API.z);
      _map.getView().setCenter(center);
      _map.getView().setZoom(zoom);
      // Flag a queryMap call if requested via URL (e.g. ?query=true)
      queryRequested = ["true", "1", "yes", "on"].includes(
        (API.query || "").toString().toLowerCase()
      );
    }
    //get visible layers
    if (API.l) {
      _setVisibleOverLayers(API.l);
    }
    if (queryRequested && center) {
      _queuePermalinkQuery(center);
    }
  };

  var _pendingPermalinkQuery = null;

  var _queuePermalinkQuery = function (center) {
    _pendingPermalinkQuery = { center: center };
  };

  var _waitForVectorSources = function (sources) {
    return new Promise(function (resolve) {
      if (!sources.length) {
        resolve();
        return;
      }
      var pending = new Set(sources);
      var keys = [];
      var onSourceReady = function (source) {
        pending.delete(source);
        if (pending.size === 0) {
          cleanup();
          resolve();
        }
      };
      var cleanup = function () {
        keys.forEach(function (key) {
          ol.Observable.unByKey(key);
        });
      };
      sources.forEach(function (source) {
        if (source.getState && source.getState() === "ready") {
          onSourceReady(source);
          return;
        }
        keys.push(
          source.on("change", function () {
            if (source.getState && source.getState() === "ready") {
              onSourceReady(source);
            }
          })
        );
      });
    });
  };

  var _runPendingPermalinkQuery = function () {
    if (
      !_pendingPermalinkQuery ||
      !_pendingPermalinkQuery.center ||
      typeof info?.queryMap !== "function"
    ) {
      return;
    }
    var center = _pendingPermalinkQuery.center;
    _pendingPermalinkQuery = null;
    var sources = [];
    Object.keys(_overLayers).forEach(function (layerId) {
      var layer = _overLayers[layerId];
      if (!layer || !layer.queryable || !layer.layer) {
        return;
      }
      if (layer.checked !== true) {
        return;
      }
      var source = layer.layer.getSource && layer.layer.getSource();
      if (source instanceof ol.source.Vector) {
        sources.push(source);
      }
    });
    _waitForVectorSources(sources).then(function () {
      _map.once("rendercomplete", function () {
        info.queryMap({
          coordinate: center,
          pixel: _map.getPixelFromCoordinate(center),
        });
      });
      _map.render();
    });
  };

  /**
   * Property: _ajaxURL
   *
   */

  var _ajaxURL = function (url, optionalProxy) {
    // relative path
    if (url.indexOf("http") != 0) {
      return url;
    }
    // same domain
    else if (url.indexOf(`${location.protocol}//${location.host}`) === 0) {
      return url;
    } else {
      if (optionalProxy) {
        return optionalProxy + encodeURIComponent(url);
      } else {
        return url;
      }
    }
  };

  /**
   * Property: _map
   * {ol.Map} The map
   */

  var _map = null;

  /**
   * Property: _projection
   * {ol.projection} The map projection
   */

  var _projection = null;

  /**
   * Property: _center
   *
   */

  var _center = null;
  /**
   * Property: _rotation
   *
   */

  var _rotation = false;

  /**
   * Property: _backgroundLayers
   * Array -  of  OpenLayers.Layer
   */

  var _backgroundLayers = [];

  /**
   * Property: _overLayers
   * {object} hash of all overlay Layers (static)
   */

  var _overLayers = {};

  /**
   * Property: _scaledDependantLayers
   * Array of {OpenLayers.Layers.WMS} .
   */

  var _scaledDependantLayers = [];

  var _scaledDependantLayersLegend = [];

  /**
   * Property: _themes
   * {object} hash of all overlay Layers (for each sub theme) - static.
   */

  var _themes = null;

  /**
   * Property: _marker
   * marker used to locate features on the map.
   * @type {ol.Overlay}
   */

  var _marker = null;

  var _topLayer = false;

  var _exclusiveLayer;

  /**
   * Property: renderer
   * @type {ol.Renderer}
   */

  var _renderer = "canvas";

  /**
   * Property: _sourceOverlay
   * @type {ol.source.Vector}
   * Used to highlight hovered vector features
   */

  var _sourceOverlay;

  /**
   * Property: _overlayFeatureLayer
   * @type {ol.layer.Vector}
   * Used to highlight hovered vector features
   */

  var _overlayFeatureLayer = false;

  /**
   * Property: _sourceSelectOverlay
   * @type {ol.source.Vector}
   * Used to highlight selected vector features
   */

  var _sourceSelectOverlay;

  /**
   * Property: _selectOverlayFeatureLayer
   * @type {ol.layer.Vector}
   * Used to highlight selected vector features
   */

  var _selectOverlayFeatureLayer = false;

  var _sourceSubSelectOverlay;

  /**
   * Property: _subSelectOverlayFeatureLayer
   * @type {ol.layer.Vector}
   * Used to highlight sub selected vector features
   */

  var _subSelectOverlayFeatureLayer = false;

  /**
   * Property: _infoLayers
   * Array of custom panel objects
   * Used to keep track of layers displayed in info panels
   */
  var _infoLayers = [];

  var _setVariables = function () {
    _proxy = configuration.getProxy();
  };

  var _initMap = function (mapoptions) {
    _zoom = parseInt(mapoptions.zoom) || 8;
    if (mapoptions.rotation === "true") {
      _rotation = true;
    } else {
      document.querySelector("#northbtn")?.remove();
    }
    _center = mapoptions.center.split(",").map(Number);
    //Projection
    switch (mapoptions.projection) {
      case "EPSG:3857":
      case "EPSG:4326":
        _projection = ol.proj.get(mapoptions.projection);
        break;

      default:
        _projection = new ol.proj.Projection({
          code: mapoptions.projection,
          extent: mapoptions.projextent.split(",").map(function (item) {
            return parseFloat(item);
          }),
        });
    }
    utils.initWMTSMatrixsets(_projection);
    var overlays = [];
    // init marker to create overlay on great marker
    search.initSearchMarker(configuration.getConfiguration().searchparameters);
    //Create overlay (red pin) used by showLocation method
    _marker = new ol.Overlay({
      positioning: "bottom-center",
      element: document.querySelector("#mv_marker"),
      stopEvent: false,
    });
    overlays.push(_marker);
    _map = new ol.Map({
      target: "map",
      controls: [
        //new ol.control.FullScreen(),
        new ol.control.Attribution({
          collapsible: true,
        }),
        new ol.control.ScaleLine({
          units: mapoptions.scaleunits || "metric",
          bar: mapoptions.scalebar === "true",
          steps: parseInt(mapoptions.scalesteps) || 2,
          text: mapoptions.scaletext == "true",
          maxWidth: 100,
        }),
        new ol.control.MousePosition({
          projection: _projection.getCode(),
          undefinedHTML: "y , x",
          className: "custom-mouse-position",
          target: document.getElementById("mouse-position"),
          coordinateFormat: function (coordinate) {
            let getCoord = ol.coordinate.toStringHDMS(
              utils.transformCoordinateSafe(
                coordinate,
                _projection.getCode(),
                "EPSG:4326"
              )
            );
            let coordStr = getCoord.replace(/ /g, "").replace("N", "N - ");
            return coordStr;
          },
        }),
      ],
      interactions: ol.interaction.defaults.defaults({
        doubleClickZoom: false,
      }),
      overlays: overlays,
      renderer: _renderer,
      view: new ol.View({
        projection: _projection,
        maxZoom: mapoptions.maxzoom || 19,
        center: _center,
        enableRotation: _rotation,
        zoom: _zoom,
        extent: mapoptions.maxextent
          ? mapoptions.maxextent.split(",").map(function (item) {
              return parseFloat(item);
            })
          : undefined,
      }),
    });

    var extent = mapoptions.extent
      ? utils.transformExtentSafe(
          mapoptions.extent.split(",").map(function (item) {
            return parseFloat(item);
          }),
          "EPSG:3857",
          mapoptions.projection
        )
      : null;

    if (extent !== null) {
      _map.getView().fit(extent, {
        size: _map.getSize(),
      });
    }

    const mapReadyEvent = new CustomEvent("map-ready", {
      detail: {
        map: _map,
      },
    });
    document.dispatchEvent(mapReadyEvent);

    _map.on("moveend", _mapChange);
    //Handle zoom change
    _map.getView().on("change:resolution", _mapZoomChange);
    return _map;
  };

  /**
   * _message Show message method.
   * @param {String} msg message to show
   * @param {String} cls class of the message
   * @param {Number} duration duration of the message in ms
   */

  var _message = function (msg, cls, duration = 5000) {
    const item = document
      .createRange()
      .createContextualFragment(
        [
          '<div class="alert ' + cls + ' alert-dismissible" role="alert">',
          '<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>',
          mviewer.tr(msg),
          "</div>",
        ].join("")
      ).firstElementChild;
    document.querySelector("#alerts-zone")?.append(item);

    setTimeout(function () {
      bootstrap.Alert.getOrCreateInstance(item).close();
    }, duration);
  };

  /**
   * _messageToast Show toast method.
   * @param {String} title
   * @param {String} msg
   * @param {Number} delay
   * @param {String} cls Bootstrap color utility class (for example, text-bg-danger)
   */

  var _messageToast = function (title, msg, delay, cls) {
    const toast = document.createElement("div");
    toast.className = `toast ${cls || ""}`;
    toast.setAttribute("role", "alert");
    toast.setAttribute("aria-live", "assertive");
    toast.setAttribute("aria-atomic", "true");
    toast.setAttribute("data-bs-delay", delay ?? 5000);
    toast.innerHTML = `
        <div class="toast-header">
          <strong class="me-auto">${title}</strong>
          <button type="button" class="btn-close${cls ? " btn-close-white" : ""}" data-bs-dismiss="toast" aria-label="${mviewer.tr("toast.close")}"></button>
        </div>
        <div class="toast-body">
          ${msg}
        </div>
      `;
    document.getElementById("toasts-zone").appendChild(toast);
    const bsToast = new bootstrap.Toast(toast);
    bsToast.show();
    toast.addEventListener("hidden.bs.toast", () => toast.remove());
  };

  var _deleteLayer = function (layername) {
    document
      .querySelectorAll(`[data-layerid='${layername}']`)
      .forEach((element) => element.remove());
    _map.removeLayer(_overLayers[layername].layer);
    delete _overLayers[layername];
  };

  /**
   * Get legend params object.
   * @param {ol.layer} layer
   * @returns params object
   */
  var _getLegendParams = (layer) => {
    var legendParams = {
      LAYER: layer.layername,
      STYLE: layer.style,
      FORMAT: "image/png",
      TRANSPARENT: true,
      // add options from layer xml config
      ...configuration.parseOwsOptions(layer.owslegendoptions),
    };

    if (layer.sld) {
      legendParams["SLD"] = encodeURIComponent(layer.sld);
    } else {
      legendParams["STYLE"] = encodeURIComponent(layer.style);
    }
    // Controlling GEOSERVER legend appearance with LEGEND_OPTIONS
    if (layer.owslegendoptions && layer.servertype == "geoserver") {
      legendParams["LEGEND_OPTIONS"] = encodeURIComponent(layer.owslegendoptions);
    }
    return legendParams;
  };

  /**
   *
   * @param {object} layer - ol.layer object
   * @param {*} scale - usefull with dynamicLegend is true
   * @returns
   */
  var _getlegendurl = function (layer, scale) {
    var legendUrl = "";
    if (layer.legendurl && !layer.styles) {
      legendUrl = layer.legendurl;
    } else if (layer.legendurl && layer.styles && layer.styles.split(",").length === 1) {
      legendUrl = layer.legendurl;
    } else if (layer.xyz) {
      legendUrl = "";
    } else if (!["vector-tms", "csv", "geojson"].includes(layer.type)) {
      legendUrl = getLegendGraphicUrl(layer.url, _getLegendParams(layer));
    }
    if (layer.dynamiclegend) {
      if (!scale) {
        scale = _calculateScale(_map.getView().getResolution());
      }
      // Controlling GEOSERVER legend appearance with LEGEND_OPTIONS - CHECK HIDEEMPTYRULES option
      if (layer.owslegendoptions?.toUpperCase().includes("HIDEEMPTYRULES")) {
        // calculate BBOX for GEOSERVER
        const extent = _map.getView().calculateExtent(_map.getSize());
        const bbox = extent.join(",");
        const proj = _projection.getCode();
        legendUrl = `${legendUrl.split("&scale=")[0]}&scale=${scale}&bbox=${bbox}&crs=${proj}`;
      } else {
        // TODO: this line of code is not robust since OGC parameter names are not case sensitive
        legendUrl = `${legendUrl.split("&scale=")[0]}&scale=${scale}`;
      }
    }
    return legendUrl;
  };

  //{styles:stylePublic, label: "Public", geometry: "Point"}
  /**
   * _drawVectorLegend draw vector legend  method.
   * @param {String} layerid
   * @param {Array} [items] Array of {styles:ol.styles , label: string, geometry: Point|Polygon|LineString).
   * When a CSV, GeoJSON or KML layer has an SLD, its cached SLD content is used
   * to render the legend instead of drawing OpenLayers styles.
   */

  var _drawVectorLegend = function (layerid, items) {
    //Remove classic getLegendUrl
    document.querySelector(`#legend-${layerid}`)?.remove();
    var canvas = document.getElementById(`vector-legend-${layerid}`);
    var layer = _overLayers[layerid];
    if (
      canvas &&
      layer?.sld &&
      ["csv", "geojson", "kml", "cluster"].includes(layer.type)
    ) {
      var sldContent = layer.layer?.get("sldContent");
      var sldContentPromise;
      if (sldContent) {
        sldContentPromise = Promise.resolve(sldContent);
      } else if (layer.sldStylePromise) {
        sldContentPromise = layer.sldStylePromise.then((vectorLayer) =>
          vectorLayer.get("sldContent")
        );
      } else {
        sldContentPromise = fetch(layer.sld).then((response) => {
          if (!response.ok) {
            throw new Error(`Unable to load SLD file: ${layer.sld}`);
          }
          return response.text();
        });
      }

      sldContentPromise
        .then(utils.sld2Legend)
        .then((sldCanvas) => {
          canvas.width = sldCanvas.width;
          canvas.height = sldCanvas.height;
          canvas.getContext("2d").drawImage(sldCanvas, 0, 0);
        })
        .catch((error) =>
          console.error(`Unable to draw SLD legend for ${layerid}:`, error)
        );
      return;
    }

    if (canvas) {
      var marginTop = 15;
      var marginLeft = 15;
      var itemHeight = 20;
      var textAlign = "Middle";
      var textBaseline = "End";
      verticalPosition = 0;
      var geomWidth = 25;
      var geomHeight = 15;
      var verticalSpace = itemHeight - geomHeight;
      var ctx = canvas.getContext("2d");
      var fontsize = 12;
      vectorContext = ol.render.toContext(ctx, {
        size: [250, items.length * itemHeight + marginTop],
      });
      items.forEach(function (item, id) {
        var geometry;
        verticalPosition += itemHeight;
        switch (item.geometry) {
          case "Point":
            geometry = new ol.geom.Point([
              marginLeft + geomWidth / 2,
              verticalPosition - geomHeight / 2,
            ]);
            break;
          case "LineString":
            geometry = new ol.geom.LineString([
              [marginLeft, -marginTop + verticalPosition],
              [marginLeft + geomWidth, -marginTop + verticalPosition + geomHeight],
            ]);
            break;

          case "Polygon":
            geometry = new ol.geom.Polygon([
              [
                [marginLeft, -marginTop + verticalPosition],
                [marginLeft, -marginTop + verticalPosition + geomHeight],
                [marginLeft + geomWidth, -marginTop + verticalPosition + geomHeight],
                [marginLeft + geomWidth, -marginTop + verticalPosition],
                [marginLeft, -marginTop + verticalPosition],
              ],
            ]);
            break;
        }

        item.styles.forEach(function (style) {
          let stl = style.clone();
          stl.setText(
            new ol.style.Text({
              textAlign: textAlign,
              textBaseline: textBaseline,
              font: fontsize + "px roboto_regular, Arial, Sans-serif",
              text: item.label,
              fill: new ol.style.Fill({ color: "rgba(153, 153, 153, 1)" }),
              offsetX: geomWidth,
              offsetY: verticalSpace,
            })
          );
          vectorContext.setStyle(stl);
          vectorContext.drawGeometry(geometry);
        });
      });
    }
  };

  var _convertScale2Resolution = function (scale) {
    return (scale * 0.28) / 1000;
  };

  /**
   * Geoloalisation
   * Private Method: _initGeolocation
   *
   */

  var _initGeolocation = function () {
    _geolocation = new ol.Geolocation({
      projection: _projection,
      trackingOptions: {
        enableHighAccuracy: true,
      },
    });
    _sourceGeolocation = new ol.source.Vector();
    var layerposition = new ol.layer.Vector({
      source: _sourceGeolocation,
    });
    _map.addLayer(layerposition);
  };

  /**
   * Private Method: initVectorOverlay
   * this layer is used to render ol.Feature in methods
   * - zoomToLocation
   */

  var _initVectorOverlay = function () {
    _sourceOverlay = new ol.source.Vector();
    _overlayFeatureLayer = new ol.layer.Vector({
      source: _sourceOverlay,
      style: mviewer.featureStyles.highlight,
    });
    _overlayFeatureLayer.set("mviewerid", "featureoverlay");
    _map.addLayer(_overlayFeatureLayer);
  };

  /**
   * Private Method: initSelectOverlay
   * this layer is used to render ol.Feature in info tool
   */

  var _initSelectOverlay = function () {
    var default_selection_style = {
      point: {
        radius: "7",
        fillcolor: "82, 98, 217",
        opacity: "0.5",
        strokecolor: "82, 98, 217",
        strokewidth: "4",
      },
      line: {
        opacity: "1",
        strokecolor: "82, 98, 217",
        strokewidth: "4",
      },
      polygon: {
        fillcolor: "82, 98, 217",
        opacity: "0.5",
        strokecolor: "82, 98, 217",
        strokewidth: "4",
      },
    };
    var selection_style = {};
    if (
      configuration.getConfiguration().styles &&
      configuration.getConfiguration().styles.selectionstyle
    ) {
      selection_style = Object.assign(
        {},
        default_selection_style,
        configuration.getConfiguration().styles.selectionstyle
      );
    } else {
      selection_style = default_selection_style;
    }
    _sourceSelectOverlay = new ol.source.Vector();
    _selectOverlayFeatureLayer = new ol.layer.Vector({
      source: _sourceSelectOverlay,
      style: getSelectStyle.bind(this, selection_style),
      mviewerid: "selectoverlay",
    });
    _map.addLayer(_selectOverlayFeatureLayer);
  };

  /**
   * Private Method: initSubSelectOverlay
   * this layer is used to render ol.Feature of sub selection in info tool
   */

  var _initSubSelectOverlay = function () {
    var default_subselection_style = {
      point: {
        radius: "7",
        fillcolor: "252, 186, 3",
        opacity: "0.5",
        strokecolor: "82, 98, 217",
        strokewidth: "2",
      },
      line: {
        opacity: "1",
        strokecolor: "252, 186, 3",
        strokewidth: "2",
      },
      polygon: {
        fillcolor: "252, 186, 3",
        opacity: "0.5",
        strokecolor: "252, 186, 3",
        strokewidth: "2",
      },
    };
    var subselection_style = {};
    if (
      configuration.getConfiguration().styles &&
      configuration.getConfiguration().styles.subselectionstyle
    ) {
      subselection_style = Object.assign(
        {},
        default_subselection_style,
        configuration.getConfiguration().styles.subselectionstyle
      );
    } else {
      subselection_style = default_subselection_style;
    }
    _sourceSubSelectOverlay = new ol.source.Vector();
    _subSelectOverlayFeatureLayer = new ol.layer.Vector({
      source: _sourceSubSelectOverlay,
      style: getSelectStyle.bind(this, subselection_style),
      mviewerid: "subselectoverlay",
    });
    _map.addLayer(_subSelectOverlayFeatureLayer);
  };

  var _initTooltip = function () {
    //Activate tooltips on tools buttons
    if (!configuration.getConfiguration().mobile) {
      $("[title]").each((i, el) => {
        [placement, trigger, html, container, template] = [
          "auto",
          "hover",
          true,
          "body",
          mviewer.templates.tooltip,
        ];
        if ($(el).attr("tooltip")) {
          // element with "tooltip" params used to custom tooltip element
          [placement, trigger, html, container, template] = $(el)
            .attr("tooltip")
            .split(","); //.map(e => `${e}`);
          template = template.split(".").forEach((e) => (t = t ? t[e] : window[e]));
        }
        // create tooltip
        $(el).tooltip({
          placement: placement,
          trigger: trigger,
          html: html,
          container: container,
          template: template,
        });
      });
    }
  };

  /**
   * Private Method: initTools
   * Tools can be set or unset. Only one tool can be enabled like a switch.
   * The default enabled tool is info (getFeatureInfo control)
   * Tools must have this methods : enable & disabled & init
   *
   */

  _initTools = function () {
    //GetFeatureInfo tool
    mviewer.tools.info = info;
    mviewer.tools.info.init();
    const appconfig = configuration.getConfiguration().application;

    //Measure tool
    if (appconfig.measuretools === "true") {
      //Load measure module
      mviewer.tools.measure = measure;
      mviewer.tools.measure.init();
    }

    //AddLayers tool
    if (appconfig.addlayerstools === "true") {
      //Load measure module
      mviewer.tools.addlayers = addlayers;
      mviewer.tools.addlayers.init();
    }

    //Drawing tool
    if (appconfig.drawtools === "true") {
      //Load drawing module
      mviewer.tools.draw = draw;
      mviewer.tools.draw.init();
    }

    //Activate GetFeatureInfo tool
    mviewer.setTool("info");

    //Measure tools
    const zoomBtnActivate = appconfig.zoomtools === "true" || !appconfig.zoomtools;
    const zoomToExtentBtnActivate =
      appconfig.initialextenttool === "true" || !appconfig.initialextenttool;
    if (zoomToExtentBtnActivate || zoomBtnActivate) {
      //Load zoom toolbar module if one of button is activate
      mviewer.tools.zoom = zoom;
      zoom.init();
    }
    if (zoomToExtentBtnActivate) zoom.initExtentBtn();
    if (zoomBtnActivate) zoom.initZoomBtn();
  };

  var _initShare = function () {
    var displayMode = API.mode || "d";
    document
      .querySelector(`#mv-display-mode input[value="${displayMode}"]`)
      ?.setAttribute("checked", "true");
    document.querySelectorAll("#mv-display-mode input").forEach((input) => {
      input.addEventListener("change", () => mviewer.setPermalink());
    });
  };

  /**
   * Private Method: _initPanelsPopup
   *
   */

  var _initPanelsPopup = function () {
    if (configuration.getConfiguration().application.help) {
      fetch(configuration.getConfiguration().application.help)
        .then((response) => {
          if (!response.ok)
            throw new Error(`HTTP ${response.status} ${response.statusText}`);
          return response.text();
        })
        .then(function (html) {
          document
            .querySelector("#help .modal-body")
            ?.insertAdjacentHTML("beforeend", html);
        })
        .catch((error) => console.error(error));
    }
  };

  /**
   * Private Method: _mapChange
   *
   *Parameter e - event
   */

  var _mapChange = function (e) {
    const sharePanel = document.querySelector("#sharepanel-popup");
    if (sharePanel && getComputedStyle(sharePanel).visibility === "visible") {
      mviewer.setPermalink();
    }
    const searchField = document.querySelector("#searchfield");
    if (search.options.features && searchField?.value) {
      search.sendElasticsearchRequest(searchField.value);
    }
  };

  /**
   * Private Method: _calculateScale
   *
   * Parameter res - resolution
   */

  var _calculateScale = function (res) {
    var ppi = 25.4 / 0.28;
    return (res * ppi) / 0.0254;
  };

  /**
   * Private Method: _mapZoomChange
   *
   *Parameter e - event
   */

  var _mapZoomChange = function (e) {
    var resolution = e.target.getResolution();
    var scale = _calculateScale(resolution);
    _updateLayersScaleDependancy(scale);
    _updateLegendsScaleDependancy(scale);
  };

  /**
   * Private Method: _getLayerByName
   *
   * Parameter name - layer name
   */

  var _getLayerByName = function (name) {
    return _map
      .getLayers()
      .getArray()
      .find((layer) => layer.get("name") === name);
  };

  var _processLayer = function (oLayer, l) {
    oLayer.layer = l;
    l.setVisible(oLayer.checked);
    l.setOpacity(oLayer.opacity);
    if (oLayer.scale && oLayer.scale.max) {
      l.setMaxResolution(_convertScale2Resolution(oLayer.scale.max));
    }
    if (oLayer.scale && oLayer.scale.min) {
      l.setMinResolution(_convertScale2Resolution(oLayer.scale.min));
    }
    l.set("name", oLayer.name);
    l.set("mviewerid", oLayer.id);
    l.set("infohighlight", oLayer.infohighlight);
    l.set("type", oLayer.type);

    if (oLayer.searchable) {
      search.processSearchableLayer(oLayer);
    }
    if (oLayer.scale) {
      _scaledDependantLayers.push(oLayer);
    }
    if (oLayer.dynamiclegend) {
      _scaledDependantLayersLegend.push(oLayer);
    }
    _overLayers[oLayer.id] = oLayer;

    if (oLayer.metadatacsw && oLayer.metadatacsw.search("http") >= 0) {
      fetch(_ajaxURL(oLayer.metadatacsw), {
        headers: { Accept: "application/xml, text/xml, */*; q=0.01" },
      })
        .then((response) => {
          if (!response.ok)
            throw new Error(`HTTP ${response.status} ${response.statusText}`);
          return response.text();
        })
        .then((text) => {
          const xml = new DOMParser().parseFromString(text, "text/xml");
          if (xml.querySelector("parsererror")) throw new Error("Invalid XML response");
          return xml;
        })
        .then(function (result) {
          var summary = "";
          const getXmlText = (selector) =>
            result.querySelector(selector)?.textContent || "";
          if (result.querySelector("dct\\:abstract, abstract")) {
            summary = `<p>${getXmlText("dct\\:abstract, abstract")}</p>`;
          } else {
            summary = `<p>${getXmlText("gmd\\:identificationInfo gmd\\:MD_DataIdentification gmd\\:abstract gco\\:CharacterString, identificationInfo MD_DataIdentification abstract CharacterString")}</p>`;
          }
          if (_overLayers[oLayer.id].metadata) {
            summary += `<a href="${
              _overLayers[oLayer.id].metadata
            }" i18n="legend.moreinfo" target="_blank">En savoir plus</a>`;
          }
          _overLayers[oLayer.id].summary = summary;

          var modifiedDate =
            getXmlText("dct\\:modified, modified") ||
            getXmlText("dct\\:created, created");
          _overLayers[oLayer.id].modifiedDate = modifiedDate;

          //use source from metadata as attribution if conf is set to "metadata"
          if (_overLayers[oLayer.id].attribution === "metadata") {
            var source = getXmlText("dc\\:source, source");
            _overLayers[oLayer.id].attribution = `Source : ${source}`;
            const attributionElement = document.getElementById(
              `${oLayer.id}-attribution`
            );
            if (attributionElement) attributionElement.textContent = `Source : ${source}`;
          }

          //update visible layers on the map
          document
            .getElementById(`${oLayer.id}-layer-summary`)
            ?.setAttribute("data-bs-content", summary);
          const dateElement = document.getElementById(`${oLayer.id}-date`);
          if (dateElement) dateElement.textContent = modifiedDate;
        })
        .catch((error) => console.error(error));
    }
    _map.addLayer(l);
    if (oLayer.type === "customlayer" && mviewer.customLayers[oLayer.id]) {
      mviewer.customLayers[oLayer.id].config = oLayer;
    }
    _events.overLayersLoaded += 1;
  };

  /**
   * Private Method: _manageLegend
   * Gère le placement et le comportement de la légende
   */
  var manageLegend = function (displayMode) {
    var isSimpleMode = displayMode === "s" || displayMode === "u";
    var isMobile = configuration.getConfiguration().mobile === true;
    const moveLegendTo = (selector) => {
      const legend = document.querySelector("#legend");
      const target = document.querySelector(selector);
      if (legend && target) target.append(legend);
    };

    manageLegend.eventsController?.abort();
    manageLegend.eventsController = new AbortController();
    const eventOptions = { signal: manageLegend.eventsController.signal };

    if (!isSimpleMode) {
      if (isMobile) {
        moveLegendTo("#legend-modal .modal-body");
        document.querySelector("#legend-panel")?.style.setProperty("display", "none");
      } else {
        moveLegendTo("#layers-container-box");
        document.querySelector("#legend-panel")?.style.setProperty("display", "none");
      }
      return;
    }

    // Mode s/u + mobile > Modale
    if (isMobile) {
      moveLegendTo("#legend-modal .modal-body");
      document.querySelector("#legend-panel")?.style.setProperty("display", "none");

      let button = document.querySelector("#btn-mode-su-menu");
      if (!button) {
        document.querySelector("#page-content-wrapper")?.insertAdjacentHTML(
          "beforeend",
          `
          <a
            id="btn-mode-su-menu"
            class="btn btn-primary"
            type="button"
            href="#"
            data-bs-toggle="modal"
            data-bs-target="#legend-modal"
            title="Afficher la légende"
            i18n="data.toggle">
            <i class="ri-equalizer-fill"></i>
            <span i18n="data.toggle"> Afficher la légende</span>
          </a>
        `
        );
      } else {
        button.setAttribute("data-bs-toggle", "modal");
        button.setAttribute("data-bs-target", "#legend-modal");
        button.setAttribute("href", "#");
      }
      return;
    }

    // Mode s/u + DESKTOP > Panel drag
    let panel = document.querySelector("#legend-panel");
    if (!panel) {
      document.querySelector("#main")?.insertAdjacentHTML(
        "beforeend",
        `
        <div id="legend-panel" class="legend-panel card open">
          <div class="card-header d-flex justify-content-between align-items-center">
            <span i18n="legend.modal.title">Légende</span>
            <button type="button" class="btn-close"></button>
          </div>
          <div class="legendPanel-body"></div>
        </div>
      `
      );
      panel = document.querySelector("#legend-panel");
    }

    moveLegendTo("#legend-panel .legendPanel-body");

    // Draggable via easyDrag si dispo
    if ($.fn.easyDrag) {
      $(panel).easyDrag({
        handle: ".card-header",
        container: $("#map"),
      });
    }

    let button = document.querySelector("#btn-mode-su-menu");
    if (!button) {
      document.querySelector("#page-content-wrapper")?.insertAdjacentHTML(
        "beforeend",
        `
        <a
          id="btn-mode-su-menu"
          class="btn btn-primary"
          type="button"
          title="Afficher la légende"
          i18n="data.toggle">
          <i class="ri-equalizer-fill"></i>
          <span i18n="data.toggle"> Afficher la légende</span>
        </a>
      `
      );
      button = document.querySelector("#btn-mode-su-menu");
    }

    button?.removeAttribute("data-bs-toggle");
    button?.removeAttribute("data-bs-target");
    button?.removeAttribute("href");

    document.querySelector("#btn-mode-su-menu")?.addEventListener(
      "click",
      function (e) {
        e.preventDefault();
        const legendPanel = document.querySelector("#legend-panel");
        if (legendPanel) {
          const isHidden = getComputedStyle(legendPanel).display === "none";
          legendPanel.style.display = isHidden ? "block" : "none";
          legendPanel.classList.toggle("open", isHidden);
        }
      },
      eventOptions
    );

    document.querySelector("#legend-panel .btn-close")?.addEventListener(
      "click",
      function () {
        const legendPanel = document.querySelector("#legend-panel");
        legendPanel?.style.setProperty("display", "none");
        legendPanel?.classList.remove("open");
      },
      eventOptions
    );

    var legendmini = configuration.getConfiguration().themes.legendmini || null;
    legendmini =
      legendmini != null ? (legendmini && legendmini === "true") || false : legendmini;
    if (panel) panel.style.display = legendmini ? "none" : "block";
  };

  /**
   * Private Method: _updateMedia
   *
   */

  var _updateMedia = function (s, displayMode) {
    switch (s) {
      case "xs":
      case "sm":
        if (_mediaSize === "xl") {
          _updateViewPort("xs", displayMode);
        }
        break;
      case "md":
      case "lg":
        if (_mediaSize === "xs") {
          _updateViewPort("xl", displayMode);
        }
        break;
    }
  };

  /**
   * Private Method: _updateViewPort
   *
   */

  var _updateViewPort = function (s, displayMode) {
    _mediaSize = s;
    if (s === "xs") {
      document.querySelectorAll("#wrapper, #main").forEach((element) => {
        element.classList.remove("xl");
        element.classList.add("xs");
      });
      document
        .querySelector("#thematic-modal .modal-body")
        ?.append(document.querySelector("#menu"));
      configuration.getConfiguration().mobile = true;
      document.querySelector("#right-panel")?.classList.remove("active");
      document.querySelector("#bottom-panel")?.classList.remove("active");
      if (displayMode) {
        document
          .querySelectorAll("#wrapper, #main")
          .forEach((element) => element.classList.add("mode-" + displayMode));
        if (displayMode === "u") {
          document.querySelector("#mv-navbar")?.remove();
        }
        if (displayMode === "s") {
          document.querySelector("#main")?.append(document.querySelector("#searchtool"));
        }
      }
    } else {
      document.querySelectorAll("#wrapper, #main").forEach((element) => {
        element.classList.remove("xs");
        element.classList.add("xl");
      });
      configuration.getConfiguration().mobile = false;
      if (displayMode !== "s" || displayMode !== "u") {
        document
          .querySelector("#sidebar-wrapper")
          ?.append(document.querySelector("#menu"));
        document
          .querySelector("#layers-container-box")
          ?.append(document.querySelector("#legend"));
      }
      if (displayMode === "s") {
        document
          .querySelector("#searchtool_nav")
          ?.append(document.querySelector("#searchtool"));
      }
    }
    manageLegend(displayMode);
  };

  /**
   * Private Method: _initDisplayMode
   *
   */

  var _initDisplayMode = function () {
    var displayMode = "d"; /* d :default, s: simple, u: ultrasimple */
    if (API.mode && (API.mode === "s" || API.mode === "u")) {
      displayMode = API.mode;
      if (API.mode === "u") {
        //Show searchtool on main div
        document.querySelector("#main")?.append(document.querySelector("#searchtool"));
        document.querySelector("#searchtool")?.classList.remove("navbar-form");
      }

      document
        .querySelectorAll("#wrapper, #main")
        .forEach((element) => element.classList.add("mode-" + displayMode));
    }
    if (window.innerWidth < 992) {
      _mediaSize = "xs";
      configuration.getConfiguration().mobile = true;
    } else {
      _mediaSize = "xl";
      configuration.getConfiguration().mobile = false;
    }
    if (configuration.getConfiguration().mobile) {
      document
        .querySelector("#thematic-modal .modal-body")
        ?.insertAdjacentHTML(
          "beforeend",
          '<ul class="sidebar-nav nav-pills nav-stacked" id="menu"></ul>'
        );
    } else {
      document
        .querySelector("#sidebar-wrapper")
        ?.insertAdjacentHTML(
          "beforeend",
          '<ul class="sidebar-nav nav-pills nav-stacked" id="menu"></ul>'
        );
    }
    manageLegend(displayMode);
    if (_mediaSize === "xs") {
      _updateViewPort("xs", displayMode);
    }
    window.addEventListener("resize", function () {
      var w = window.innerWidth;
      var s = "";
      if (w < 768) {
        s = "xs";
      } else if (w < 992) {
        s = "sm";
      } else if (w < 1200) {
        s = "md";
      } else if (w >= 1200) {
        s = "lg";
      }
      if (s !== _bsize) {
        _bsize = s;
        _updateMedia(_bsize, displayMode);
        manageLegend(displayMode);
      }
    });
  };

  /**
   * Private Method: _initDataList
   *
   * Parameter
   */

  var _initDataList = function () {
    var htmlListGroup = "";
    var reverse_themes = [];
    _themes = configuration.getThemes();
    var topics = false;
    if (API.topics) {
      topics = API.topics.split(",");
    }
    Object.values(_themes).forEach(function (theme) {
      if (topics) {
        if (topics.indexOf(theme.id) >= 0) {
          reverse_themes.push(theme);
        }
      } else {
        reverse_themes.push(theme);
      }
    });

    reverse_themes.reverse().forEach(function (theme) {
      var reverse_layers = [];
      var groups = [];
      var classes = [];
      var view = {
        id: theme.id,
        // layerid: !_.isEmpty(theme?.layers) && _.keys(theme.layers)[0],
        name: theme.name,
        icon: theme.icon,
        layers: false,
        groups: false,
        toggleAllLayers: false,
        cls: "",
      };
      if (
        configuration.getConfiguration().application.togglealllayersfromtheme === "true"
      ) {
        view.toggleAllLayers = true;
        classes.push("empty");
      }
      //GROUPS
      if (_themes[theme.id].groups) {
        classes.push("level-1");
        Object.values(_themes[theme.id].groups).forEach(function (group) {
          var grp = { title: group.name, layers: [] };
          Object.values(group.layers).forEach(function (layer) {
            if (layer.showintoc) {
              grp.layers.unshift(layer);
            }
          });
          groups.push(grp);
        });
        Object.values(_themes[theme.id].layers).forEach(function (layer) {
          if (layer.showintoc) {
            reverse_layers.push(layer);
          }
        });
        view.layers = reverse_layers.reverse();
        view.cls = classes.join(" ");
        view.groups = groups;
        // view.cls = classes.join(" ");
        //NO GROUPS
      } else {
        Object.values(_themes[theme.id].layers).forEach(function (layer) {
          if (layer.showintoc) {
            reverse_layers.push(layer);
          }
        });
        view.layers = reverse_layers.reverse();
        view.cls = classes.join(" ");
      }
      htmlListGroup += _renderHTMLFromTemplate(mviewer.templates.theme, view);
    });
    var panelMini = configuration.getConfiguration().themes.mini;
    panelMini = (panelMini && panelMini === "true") || false;
    var legendmini = configuration.getConfiguration().themes.legendmini || null;
    legendmini =
      legendmini != null ? (legendmini && legendmini === "true") || false : legendmini;

    if (panelMini === true) {
      mviewer.toggleMenu(false);
    }

    if (legendmini === true) {
      mviewer.toggleLegend(false);
    }

    document.querySelector("#menu").innerHTML = htmlListGroup;
    initMenu();
    // Open theme item if set to collapsed=false
    if (configuration.getConfiguration().themes.theme !== undefined) {
      const expanded_theme = configuration
        .getConfiguration()
        .themes.theme.filter((obj) => obj.collapsed === "false");
      if (expanded_theme.length > 0) {
        document.querySelector(`#theme-layers-${expanded_theme[0].id}>a`)?.click();
      }
    }
    //Add remove and add layers button on them
    if (
      configuration.getConfiguration().application.togglealllayersfromtheme === "true"
    ) {
      document.querySelectorAll(".toggle-theme-layers").forEach((button) => {
        button.addEventListener("click", mviewer.toggleAllThemeLayers);
      });
    }
  };

  // manage legend display
  var _setLayerScaleStatus = function (layer, scale) {
    if (layer.scale) {
      var isVector = layer.vectorlegend;
      var isVisible = scale >= layer.scale.min && scale <= layer.scale.max;
      if (isVector) {
        return _setVectorLegendStatus(layer, isVisible);
      }
      _setUrlLegendStatus(layer, isVisible);
    }
  };

  // manage display for vector legend
  var _setVectorLegendStatus = (layer, visible) => {
    var panel = document.getElementById(`vector-legend-${layer.id}`);
    if (!panel) {
      return;
    }
    var cl = `hide${layer.id}`;
    if (visible) {
      panel.classList.remove("hidden");
      panel.parentElement?.parentElement
        ?.querySelectorAll(`.${cl}`)
        .forEach((element) => element.remove());
    } else {
      panel.classList.add("hidden");
      if (!panel.parentElement?.parentElement?.querySelector(`.${cl}`)) {
        var img = `<img class="${cl} img-responsive" src="img/invisible.png" style="max-width:30%">`;
        panel.parentElement?.insertAdjacentHTML("beforeend", img);
      }
    }
  };

  // manage static legend display
  var _setUrlLegendStatus = function (layer, visible) {
    var legendUrl = _getlegendurl(layer);
    var panel = document.getElementById(`legend-${layer.id}`);
    if (!panel) {
      return;
    }
    if (visible) {
      panel.src = legendUrl;
      panel.closest("li")?.classList.remove("glyphicon", "mv-invisible");
    } else {
      panel.src = "img/invisible.png";
      panel.closest("li")?.classList.add("glyphicon", "mv-invisible");
    }
  };

  var _setLayerLegend = function (layer, scale) {
    if (layer.dynamiclegend) {
      var legendUrl = _getlegendurl(layer, scale);
      const legend = document.querySelector(`#legend-${layer.id}`);
      if (legend) {
        legend.src = legendUrl;
      }
    }
  };

  var _updateLayersScaleDependancy = function (scale) {
    _scaledDependantLayers.forEach(function (item) {
      _setLayerScaleStatus(item, scale);
    });
  };

  var _updateLegendsScaleDependancy = function (scale) {
    _scaledDependantLayersLegend.forEach(function (item) {
      _setLayerLegend(item, scale);
    });
  };

  var _setThemeStatus = function (id, prop) {
    var theme = document.querySelector(`#theme-layers-${id}`);
    if (!prop) {
      prop = _getThemeStatus(id);
    }
    switch (prop.status) {
      case "empty":
        theme.classList.remove("half", "full");
        theme.classList.add(prop.status);
        break;
      case "full":
        theme.classList.remove("half", "empty");
        theme.classList.add(prop.status);
        break;
      case "half":
        theme.classList.remove("empty", "full");
        theme.classList.add(prop.status);
        break;
    }
    theme.querySelector(".toggle-theme-layers .badge").textContent = [
      prop.visible,
      prop.all,
    ].join("/");
  };

  _getThemeStatus = function (id) {
    var theme = document.querySelector(`#theme-layers-${id}`);
    var nbLayers = theme.querySelectorAll("input").length;
    var visLayers = theme.querySelectorAll("input[value='true']").length;
    var status = "";
    if (visLayers === 0) {
      status = "empty";
    } else if (visLayers === nbLayers) {
      status = "full";
    } else {
      status = "half";
    }
    return { visible: visLayers, all: nbLayers, status: status };
  };

  /**
   * Method: _createBaseLayer
   * Create an {OpenLayers.Layer}.OSM|WMTS|WMS
   *
   * Parameters:
   * params - [ xml ] a baselayer node    present in config.xml.
   */

  var _createBaseLayer = function (baselayer) {
    var crossorigin = configuration.getCrossorigin();
    var l;
    function setBaseOpacity(layer, value) {
      if (layer && value) {
        layer.setOpacity(Number(value));
      }
    }
    switch (baselayer.type) {
      case "fake":
        l = new ol.layer.Base({});
        _backgroundLayers.push(l);
        l.set("name", baselayer.label);
        l.set("blid", baselayer.id);
        break;
      case "vector-tms":
        let vecLayer = new ol.layer.VectorTile({
          opacity: baselayer.opacity,
          title: baselayer.title,
          source: new ol.source.VectorTile({
            url: baselayer.url,
            format: new ol.format.MVT(),
            maxZoom: baselayer.maxzoom,
            minZoom: baselayer.minZoom,
          }),
          declutter: configurationUtils.normalizeDeclutter(baselayer.declutter, false),
        });
        l = vecLayer;
        _backgroundLayers.push(l);
        _map.addLayer(l);
        if (baselayer.styleurl) {
          fetch(baselayer.styleurl).then(function (response) {
            response.json().then(function (glStyle) {
              olms.applyStyle(vecLayer, glStyle, baselayer.style);
            });
          });
        }
        l.set("name", baselayer.label);
        l.set("blid", baselayer.id);
        break;
      case "WMS":
        var params = {
          LAYERS: baselayer.layers,
          VERSION: "1.1.1",
          FORMAT: baselayer.format,
          TRANSPARENT: false,
        };
        if (baselayer.tiled !== "false") {
          params.TILED = true;
        }

        // Use owsoptions to overload default Getmap params
        Object.assign(params, getParamsFromOwsOptionsString(baselayer.owsoptions));

        l = new ol.layer.Tile({
          source: new ol.source.TileWMS({
            url: baselayer.url,
            crossOrigin: crossorigin,
            maxZoom: baselayer.maxzoom || 18,
            params: params,
            attributions: baselayer.attribution,
          }),
          visible: false,
        });
        l.set("name", baselayer.label);
        l.set("blid", baselayer.id);
        setBaseOpacity(l, baselayer.opacity);
        _backgroundLayers.push(l);
        _map.addLayer(l);
        break;
      case "WMTS":
        if (baselayer.fromcapacity === "false") {
          var matrixset = baselayer.matrixset;
          var projectionExtent = _projection.getExtent();
          l = new ol.layer.Tile({
            source: new ol.source.WMTS({
              url: baselayer.url,
              crossOrigin: crossorigin,
              layer: baselayer.layers,
              matrixSet: matrixset,
              style: baselayer.style,
              format: baselayer.format,
              attributions: baselayer.attribution,
              projection: _projection,
              tileGrid: new ol.tilegrid.WMTS({
                origin: ol.extent.getTopLeft(projectionExtent),
                resolutions: utils.getWMTSTileResolutions(matrixset),
                matrixIds: utils.getWMTSTileMatrix(matrixset),
              }),
            }),
          });
          l.setVisible(false);
          l.set("name", baselayer.label);
          l.set("blid", baselayer.id);
          setBaseOpacity(l, baselayer.opacity);
          _map.addLayer(l);
          _backgroundLayers.push(l);
        } else {
          const capabilitiesUrl = new URL(_ajaxURL(baselayer.url), document.baseURI);
          new URLSearchParams({
            SERVICE: "WMTS",
            VERSION: "1.0.0",
            REQUEST: "GetCapabilities",
          }).forEach((value, key) => capabilitiesUrl.searchParams.append(key, value));
          fetch(capabilitiesUrl, {
            headers: { Accept: "application/xml, text/xml, */*; q=0.01" },
          })
            .then((response) => {
              if (!response.ok)
                throw new Error(`HTTP ${response.status} ${response.statusText}`);
              return response.text();
            })
            .then((text) => {
              const xml = new DOMParser().parseFromString(text, "text/xml");
              if (xml.querySelector("parsererror"))
                throw new Error("Invalid XML response");
              return xml;
            })
            .then(function (xml) {
              var getCapabilitiesResult = new ol.format.WMTSCapabilities().read(xml);
              var WMTSOptions = ol.source.WMTS.optionsFromCapabilities(
                getCapabilitiesResult,
                {
                  layer: baselayer.layers,
                  matrixSet: baselayer.matrixset,
                  format: baselayer.format,
                  style: baselayer.style,
                }
              );
              WMTSOptions.attributions = baselayer.attribution;
              l = new ol.layer.Tile({ source: new ol.source.WMTS(WMTSOptions) });
              l.set("name", baselayer.label);
              l.set("blid", baselayer.id);
              setBaseOpacity(l, baselayer.opacity);
              _map.getLayers().insertAt(0, l);
              _backgroundLayers.push(l);
              if (baselayer.visible === "true") {
                l.setVisible(true);
              } else {
                l.setVisible(false);
              }
            })
            .catch((error) => console.error(error));
        }
        break;

      case "OSM":
        l = new ol.layer.Tile({
          source: new ol.source.OSM({
            url: baselayer.url,
            crossOrigin: "anonymous",
            maxZoom: baselayer.maxzoom || 18,
            attributions: baselayer.attribution,
          }),
          visible: false,
        });
        l.set("name", baselayer.label);
        l.set("blid", baselayer.id);
        setBaseOpacity(l, baselayer.opacity);
        _backgroundLayers.push(l);
        _map.addLayer(l);
        break;
    }
    // manage attribution by layer
    let isCollapsible = baselayer?.attributioncollapsible;
    l.set("attributioncollapsible", ["true", "", undefined].includes(isCollapsible));
    // on baselayer change, set attribution collapsible
    l.on("change:visible", function (event) {
      // don't set collapsible if layer is not visible
      if (event.oldValue) return;
      // set collapsible attribution param according to baselayer settings
      _map
        .getControls()
        .getArray()
        .find((control) => control instanceof ol.control.Attribution)
        .setCollapsible(event.target.get("attributioncollapsible"));
    });
  };

  /**
   * Private Method: _getVisibleOverLayers
   *
   */

  var _getVisibleOverLayers = function () {
    var layers = [];
    Object.values(_overLayers).forEach(function (item) {
      var layerparams = [];
      if (item.layer.getVisible() && item.showintoc) {
        layerparams.push(item.layerid);
        if (item.type === "wms" && !item.xyz) {
          //get current style if many styles
          var sourceParams = _getWmsSourceParams(item);
          if (item.styles && sourceParams && sourceParams.STYLES) {
            layerparams.push(sourceParams.STYLES.trim());
          } else {
            layerparams.push("");
          }
          //get current filter if necessary
          var activeFilter = mviewer.getWmsFilterExpression(item, sourceParams);
          // pass filte to CQL format to get shortest URI
          activeFilter = ogcToCql(activeFilter);
          if (item.attributefilter && activeFilter) {
            layerparams.push(activeFilter.trim());
          } else {
            layerparams.push("");
          }
          //get current time filter if necessary
          if (item.timefilter && sourceParams && sourceParams["TIME"]) {
            layerparams.push(sourceParams["TIME"]);
          }
        }

        layers.push(layerparams.join("*").replace(/\*$/i, ""));
      }
    });
    return layers.join(",");
  };

  /**
   * Private Method: _setVisibleOverLayers
   *
   */

  var _setVisibleOverLayers = function (lst, isCql) {
    var errors = [];
    var errorLayers = [];
    var layers = lst.split(",");
    var layersWithOptions = {};
    layers.forEach(function (layer, i) {
      //search layer by id or by name in overLayers collection
      //layer with options - layername*style*filter*time
      var layerWithOptions = layer.split("*");
      var richLayer = {};
      var layerIdOrName = layerWithOptions[0];
      switch (layerWithOptions.length) {
        case 2:
          richLayer.style = layerWithOptions[1];
          break;
        case 3:
          richLayer.style = layerWithOptions[1];
          // cql from URI
          richLayer.filter = layerWithOptions[2];
          break;
        case 4:
          richLayer.style = layerWithOptions[1];
          richLayer.filter = layerWithOptions[2];
          richLayer.time = layerWithOptions[3];
          break;
      }
      if (richLayer.filter) {
        richLayer.filter = cqlToOGC(richLayer.filter, true);
      }

      var l = false;
      if (
        mviewer.getLayers()[layerIdOrName] &&
        mviewer.getLayers()[layerIdOrName].showintoc &&
        mviewer.getLayers()[layerIdOrName].layer
      ) {
        //layerIdOrName is layerid
        l = mviewer.getLayers()[layerIdOrName].layer;
        richLayer.layerid = layerIdOrName;
        richLayer.name = mviewer.getLayers()[layerIdOrName].name;
      } else {
        //layerIdOrName is layername
        l = _getLayerByName(layerIdOrName);
        richLayer.name = layerIdOrName;
        if (l) {
          richLayer.layerid = l.get("mviewerid");
        } else {
          richLayer.layerid = layerIdOrName;
        }
      }
      layersWithOptions[richLayer.layerid] = richLayer;

      if (l) {
        l.getSource() ? l.setVisible(true) : l.setVisible(true);
      } else {
        errors.push(i);
      }
    });
    errors.forEach(function (err) {
      errorLayers.push(layers[err]);
      delete layers[err];
    });
    if (errorLayers.length > 0) {
      mviewer.alert(
        `Couche(s) ${errorLayers.join(", ")} non disponible(s)`,
        "alert-danger"
      );
    }
    _overwiteThemeProperties(layersWithOptions);
  };

  /**
   * Private Method: _showCheckedLayers
   *
   * Parameter
   */

  var _showCheckedLayers = function () {
    Object.values(_overLayers)
      .filter((l) => l.checked)
      .forEach(function (layer) {
        if (layer) {
          var l = layer.layer;
          if (
            l &&
            !document.querySelector(
              `.list-group-item.mv-layer-details[data-layerid='${layer.id}']`
            )
          ) {
            l.src ? l.src.setVisible(true) : l.setVisible(true);
            mviewer.addLayer(layer);
          }
        }
      });
  };

  /**
   * Private Method: _overwiteThemeProperties
   *
   * Parameter: layers (Hash of richlayers (layerid, style, filter))
   */

  var _overwiteThemeProperties = function (layersWithOptions) {
    var showLayer = function (layerControler, layerOptions) {
      layerControler.checked = true;
      layerControler.visiblebydefault = true;
      var li = document.querySelector(
        `.mv-nav-item[data-layerid='${layerControler.layerid}']`
      );
      var sourceParams = _getWmsSourceParams(layerControler);
      if (layerOptions.style && layerControler.type === "wms" && !layerControler.xyz) {
        if (sourceParams) {
          sourceParams["STYLES"] = layerOptions.style;
        }
        layerControler.style = layerOptions.style;
        layerControler.legendurl = _getlegendurl(layerControler);
      }
      if (layerOptions.filter && layerControler.type === "wms" && !layerControler.xyz) {
        mviewer.setWmsFilterParam(layerControler, sourceParams, layerOptions.filter);
        layerControler.filter = layerOptions.filter;
      }
      mviewer.toggleLayer(li);
      if (layerOptions.time && layerControler.type === "wms" && !layerControler.xyz) {
        //layerControler.layer.getSource().getParams()['TIME'] = layerOptions.time;
        var timeControl = document.querySelector(
          `#${layerControler.layerid}-layer-timefilter`
        );
        if (timeControl?.classList.contains("mv-slider-timer")) {
          timeControl.slider(
            "setValue",
            layerControler.timevalues.indexOf(layerOptions.time),
            true,
            true
          );
        }
      }
    };

    var hideLayer = function (layerControler) {
      layerControler.checked = false;
      if (layerControler.layer && layerControler.showintoc) {
        layerControler.layer.setVisible(false);
      }
      layerControler.visiblebydefault = false;
    };
    Object.values(_themes).forEach(function (theme) {
      Object.values(theme.layers).forEach(function (l) {
        if (layersWithOptions[l.layerid]) {
          var options = layersWithOptions[l.layerid];
          showLayer(l, options);
        } else {
          hideLayer(l);
        }
      });
      Object.values(theme.groups).forEach(function (group) {
        Object.values(group.layers).forEach(function (l) {
          if (layersWithOptions[l.layerid]) {
            var options = layersWithOptions[l.layerid];
            showLayer(l, options);
          } else {
            hideLayer(l);
          }
        });
      });
    });
  };

  /**
   * Private Method:  parseWMCResponse
   *
   */

  var _parseWMCResponse = function (response, wmcid) {
    var crossorigin = configuration.getCrossorigin();
    var wmc = response.querySelector("ViewContext");
    var wmc_extent = {};
    const boundingBox = wmc.querySelector("General > BoundingBox");
    wmc_extent.srs = boundingBox.getAttribute("SRS");
    wmc_extent.minx = parseInt(boundingBox.getAttribute("minx"));
    wmc_extent.miny = parseInt(boundingBox.getAttribute("miny"));
    wmc_extent.maxx = parseInt(boundingBox.getAttribute("maxx"));
    wmc_extent.maxy = parseInt(boundingBox.getAttribute("maxy"));
    var map_extent = utils.transformExtentSafe(
      [wmc_extent.minx, wmc_extent.miny, wmc_extent.maxx, wmc_extent.maxy],
      wmc_extent.srs,
      _projection.getCode()
    );
    var title =
      wmc.querySelector("General > Title")?.textContent || wmc.getAttribute("id");
    var themeLayers = {};
    var layerRank = 0;
    wmc.querySelectorAll("LayerList > Layer").forEach(function (layerElement) {
      layerRank += 1;
      // we only consider queryable layers
      if (layerElement.getAttribute("queryable") == "1") {
        var oLayer = {};
        oLayer.checked = layerElement.getAttribute("hidden") === "0";
        oLayer.id = layerElement.querySelector(":scope > Name")?.textContent;
        oLayer.rank = layerRank;
        oLayer.infospanel = "right-panel";
        oLayer.layerid = layerElement.querySelector(":scope > Name")?.textContent;
        oLayer.layername = oLayer.id;
        oLayer.name = layerElement.querySelector(":scope > Title")?.textContent;
        oLayer.title = layerElement.querySelector(":scope > Title")?.textContent;
        oLayer.attribution =
          layerElement.querySelector("attribution Title")?.textContent || "";
        oLayer.metadata = layerElement
          .querySelector("MetadataURL > OnlineResource")
          ?.getAttribute("xlink:href");
        //fixme
        if (oLayer.metadata && oLayer.metadata.search("geonetwork") > 1) {
          var mdid = oLayer.metadata.split("#/metadata/")[1];
          oLayer.metadatacsw =
            oLayer.metadata.substring(0, oLayer.metadata.search("geonetwork")) +
            "geonetwork/srv/eng/csw?SERVICE=CSW&VERSION=2.0.2&REQUEST=GetRecordById&elementSetName=full&ID=" +
            mdid;
        }
        oLayer.style = layerElement.querySelector(
          "StyleList > Style[current='1'] > Name"
        )?.textContent;
        oLayer.sld = layerElement
          .querySelector("StyleList > Style[current='1'] > SLD > OnlineResource")
          ?.getAttribute("xlink:href");
        if (
          !oLayer.sld &&
          layerElement.querySelectorAll("StyleList > Style > Name").length > 1
        ) {
          oLayer.styles = [...layerElement.querySelectorAll("StyleList > Style > Name")]
            .map((name) => name.textContent)
            .join(",");
          oLayer.stylesalias = oLayer.styles;
        }
        oLayer.url = layerElement
          .querySelector("Server > OnlineResource")
          ?.getAttribute("xlink:href");
        oLayer.queryable = true;
        oLayer.infoformat = "text/html";
        oLayer.format = layerElement.querySelector(
          "FormatList > Format[current='1']"
        )?.textContent;
        oLayer.visiblebydefault = oLayer.checked;
        oLayer.tiled = false;
        oLayer.legendurl = _getlegendurl(oLayer);
        oLayer.opacity = parseFloat(
          layerElement.querySelector("opacity")?.textContent || "1"
        );
        var minscale = parseFloat(
          layerElement.querySelector("MinScaleDenominator")?.textContent
        );
        var maxscale = parseFloat(
          layerElement.querySelector("MaxScaleDenominator")?.textContent
        );
        if (!isNaN(minscale) || !isNaN(maxscale)) {
          oLayer.scale = {};
          if (!isNaN(minscale)) {
            oLayer.scale.min = minscale;
          }
          if (!isNaN(maxscale)) {
            oLayer.scale.max = maxscale;
          }
        }

        oLayer.theme = wmcid;
        themeLayers[oLayer.id] = oLayer;
        var wms_params = {
          LAYERS: oLayer.id,
          STYLES: oLayer.style,
          FORMAT: "image/png",
          TRANSPARENT: true,
        };
        if (oLayer.sld) {
          wms_params["SLD"] = oLayer.sld;
        }
        var l = new ol.layer.Image({
          source: new ol.source.ImageWMS({
            url: oLayer.url,
            crossOrigin: crossorigin,
            params: wms_params,
          }),
        });

        l.setVisible(oLayer.checked);
        l.setOpacity(oLayer.opacity);
        if (oLayer.scale && oLayer.scale.max) {
          l.setMaxResolution(_convertScale2Resolution(oLayer.scale.max));
        }
        if (oLayer.scale && oLayer.scale.min) {
          l.setMinResolution(_convertScale2Resolution(oLayer.scale.min));
        }
        l.set("name", oLayer.name);
        l.set("mviewerid", oLayer.id);
        themeLayers[oLayer.id].layer = l;
        _overLayers[oLayer.id] = themeLayers[oLayer.id];
        if (oLayer.scale) {
          _scaledDependantLayers.push(oLayer);
        }
      }
    });
    return { title: title, extent: map_extent, layers: themeLayers };
  };

  var _flash = function (feature, source) {
    var duration = 1000;
    var start = new Date().getTime();
    var listenerKey;

    function animate(event) {
      var vectorContext = ol.render.getVectorContext(event);
      var flashGeom = feature.getGeometry().clone();
      var elapsed = event.frameState.time - start;
      var elapsedRatio = elapsed / duration;
      // radius will be 5 at start and 30 at end.
      var radius = ol.easing.easeOut(elapsedRatio) * 25;
      var opacity = ol.easing.easeOut(1 - elapsedRatio);

      var flashStyle = new ol.style.Style({
        image: new ol.style.Circle({
          radius: radius,
          snapToPixel: false,
          stroke: new ol.style.Stroke({
            color: "rgba(255, 0, 0, " + opacity + ")",
            width: 3,
            opacity: opacity,
          }),
        }),
      });
      vectorContext.setStyle(flashStyle);
      vectorContext.drawGeometry(flashGeom);
      if (elapsed > duration) {
        ol.Observable.unByKey(listenerKey);
        source.removeFeature(feature);
        return;
      }
      // tell OL to continue postcompose animation
      _map.render();
    }
    listenerKey = _getLayerByName("flash").on("postrender", animate);
  };

  var _calculateTicksPositions = function (values) {
    var min = values[0];
    var max = values[values.length - 1];
    var interval = max - min;
    var positions = [0];
    for (var i = 1; i < values.length - 1; ++i) {
      var val = values[i];
      var pos = parseInt(((val - min) / interval) * 100);
      positions.push(pos);
    }
    positions.push(100);
    return positions;
  };

  var _createPseudoTicks = function (values) {
    var ticks = [];
    for (var i = 0; i <= values.length - 1; ++i) {
      ticks.push(i);
    }
    return ticks;
  };

  /**
   * Private Method: _getLonLatZfromGeometry
   *
   */

  var _getLonLatZfromGeometry = function (geometry, proj, maxzoom) {
    var xyz = {};
    var coordinates;
    //For Point or multiPoints with one point
    if (geometry.getType() === "MultiPoint" && geometry.getPoints().length === 1) {
      coordinates = geometry.getPoints()[0].flatCoordinates;
      xyz = { lon: coordinates[0], lat: coordinates[1], zoom: maxzoom || 15 };
    } else if (geometry.getType() === "Point") {
      coordinates = geometry.getFlatCoordinates();
      xyz = { lon: coordinates[0], lat: coordinates[1], zoom: maxzoom || 15 };
    } else {
      var extent = geometry.getExtent();
      var projExtent = utils.transformExtentSafe(extent, proj, _projection.getCode());
      var resolution = _map.getView().getResolutionForExtent(projExtent, _map.getSize());
      var zoom = parseInt(_map.getView().getZoomForResolution(resolution));
      if (maxzoom && zoom > maxzoom) {
        zoom = maxzoom;
      }
      if (geometry.getType() === "Polygon") {
        coordinates = geometry.getInteriorPoint().getCoordinates();
      } else if (geometry.getType() === "MultiPolygon") {
        coordinates = geometry.getInteriorPoints().getPoint(0).getCoordinates();
      } else {
        coordinates = geometry.getClosestPoint(ol.extent.getCenter(extent));
      }
      xyz = { lon: coordinates[0], lat: coordinates[1], zoom: zoom };
    }
    return xyz;
  };

  // returns name of language in its own language, ie autonym
  // eg: de -> Deutsch, en -> English, fr -> français ...
  const getLangNameAutonym = (langCode) =>
    new Intl.DisplayNames([langCode], { type: "language" }).of(langCode);

  var _configureTranslate = function (dic) {
    var lang = configuration.getLang();
    var languages = configuration.getLanguages();
    if (languages.length > 1) {
      var langitems = [];
      var showHelp = configuration.getConfiguration().application.showhelp === "true";
      languages.forEach(function (language) {
        var langStr = "";
        var icon = language;
        var p = 0;
        switch (language) {
          case "en":
            icon = "gb"; // england
            break;
          case "ar":
            icon = "sa"; // saudi arabia
            break;
          case "uk":
            icon = "ua"; // ukraine
            break;
          case "ko":
            icon = "kr"; // south korea
            break;
          case "sl":
            icon = "si"; // slovenia
            break;
          case "sq":
            icon = "al"; // albania
            break;
          case "sv":
            icon = "se"; // sweden
            break;
          default:
            icon = language;
        }

        // set no padding for the first item element
        // help popup only
        // set to right padding to take into account language dropdown menu syle
        langitems.push(
          '<li type="button" class="mv-translate""><a class="dropdown-item" href="#" idlang="' +
            language +
            '"><span style="margin-right: 5px;" class="flag-icon flag-icon-squared flag-icon-' +
            icon +
            '"></span><span>' +
            getLangNameAutonym(language) +
            "</span></a></li>"
        );
      });

      // if help popup only
      if (showHelp) {
        document
          .querySelectorAll("#lang-button, #lang-selector")
          .forEach((element) => element.classList.add("enabled"));
        document
          .querySelector("#lang-body>ul")
          ?.insertAdjacentHTML("beforeend", langitems.join(""));
        document
          .querySelector("#lang-selector>ul")
          ?.insertAdjacentHTML("beforeend", langitems.join(""));
        document
          .querySelector("#help .modal-body")
          ?.insertAdjacentHTML(
            "beforeend",
            '<ul class="langList">' + langitems.join("") + "</ul>"
          );
      } else {
        // display selector or modal according to device
        document
          .querySelectorAll("#lang-button, #lang-selector")
          .forEach((element) => element.classList.add("enabled"));
        document
          .querySelector("#lang-body>ul")
          ?.insertAdjacentHTML("beforeend", langitems.join(""));
        document
          .querySelector("#lang-selector>ul")
          ?.insertAdjacentHTML("beforeend", langitems.join(""));
      }
      document.querySelectorAll(".mv-translate a").forEach((link) =>
        link.addEventListener("click", function () {
          let activeLangItemsOld = document.querySelectorAll(
            ".mv-translate a.activeLang"
          );
          activeLangItemsOld.forEach((i) => {
            i.classList.remove("activeLang");
          });
          let langElementItems = document.querySelectorAll(
            '[idlang="' + this.getAttribute("idlang") + '"]'
          );
          langElementItems.forEach((i) => {
            i.classList.add("activeLang");
          });
          _changeLanguage(this.getAttribute("idlang"));

          if (languages.length > 1) {
            // only make items hidden if there are multiple languages

            //hide current lang mst and show new mst

            // close lang selector
            if (configuration.getConfiguration().mobile) {
              $("#lang-popup").modal("hide");
            } else {
              document
                .querySelectorAll(".mv-translate")
                .forEach((element) => element.classList.remove("active"));
            }

            var available_info_panels = [];

            var all_panels_selectors = ["#right-panel", "#bottom-panel", "#modal-panel"];
            all_panels_selectors.forEach((selector) => {
              full_selector = selector + " .popup-content";
              if (document.querySelector(full_selector)?.innerHTML.trim() !== "") {
                // add panel selector to the array
                available_info_panels.push(selector);
              }
            });
            // in case no panel selector  found, defaults to right panel
            if (available_info_panels.length === 0) {
              available_info_panels = ["#right-panel"];
            }

            // apply translations to all panels
            available_info_panels.forEach((info_panel_selector_to_use) => {
              // hide other languages slides
              document
                .querySelectorAll(
                  `${info_panel_selector_to_use} .carousel-inner li.item:not(.mst_${configuration.getLang()})`
                )
                .forEach((element) => {
                  element.classList.add("hidden-item");
                  element.classList.remove("item");
                });
              // show those of the new language
              document
                .querySelectorAll(
                  `${info_panel_selector_to_use} .carousel-inner li.mst_${this.getAttribute("idlang")}`
                )
                .forEach((element) => {
                  element.classList.add("item");
                  element.classList.remove("hidden-item");
                });
              // find inside div with id right-panel the div with class carousel-inner and hide all divs that contain item inside of it
              document
                .querySelectorAll(`${info_panel_selector_to_use} .carousel-inner li.item`)
                .forEach((element) => {
                  element.style.display = "none";
                });

              // show the div that contains the clicked language in its class
              document
                .querySelectorAll(
                  `${info_panel_selector_to_use} .carousel-inner li.item.mst_${this.getAttribute("idlang")}`
                )
                .forEach((element) => {
                  element.style.display = "";
                });
              //close panel if opened to trigger reload
              document
                .querySelector(info_panel_selector_to_use)
                ?.classList.remove("active");
              // unselect points
              mviewer.hideLocation();
            });

            document.querySelector("#mv_marker")?.style.setProperty("display", "none");
          }
        })
      );
    }

    mviewer.lang = {};
    //load i18n for all languages availables
    Object.entries(dic).forEach(function ([lang, values]) {
      mviewer.lang[lang] = i18n.create({ values });
    });
    if (mviewer.lang[lang]) {
      mviewer.tr = mviewer.lang[lang];
      _elementTranslate("body");
      mviewer.lang.lang = lang;
      let langElementItems = document.querySelectorAll('[idlang="' + lang + '"]');
      langElementItems.forEach((i) => {
        i.classList.add("activeLang");
      });
    } else {
      console.log("langue non disponible " + lang);
    }
    mviewer.lang.changeLanguage = _changeLanguage;
  };

  var _initTranslate = function () {
    mviewer.tr = function (s) {
      return s;
    };
    if (configuration.getLang()) {
      var extraFile = configuration.getConfiguration().application.langfile;
      var defaultFile = "mviewer.i18n.json";
      if (!extraFile) {
        fetch(defaultFile, {
          headers: { Accept: "application/json, text/javascript, */*; q=0.01" },
        })
          .then((response) => {
            if (!response.ok)
              throw new Error(`HTTP ${response.status} ${response.statusText}`);
            return response.json();
          })
          .then(_configureTranslate)
          .catch(function (error) {
            console.log("Error: can't load JSON lang file!");
          });
      } else {
        Promise.all([
          fetch(defaultFile).then((r) => r.json()),
          fetch(extraFile).then((r) => r.json()),
        ]).then(
          function ([globalDic, extraDic]) {
            utils.deepExtend(globalDic, extraDic);
            _configureTranslate(globalDic);
          },
          function () {
            console.log("Error: can't load all JSON lang files!");
          }
        );
      }
    }
  };

  /**
   * Translate DOM elements
   * @param {string|HTMLElement} element CSS selector, HTML fragment, or element to translate.
   */

  var _elementTranslate = function (element) {
    // translate each html elements with i18n as attribute
    var lang = configuration.getLang();
    var htmlType = [
      "placeholder",
      "title",
      "accesskey",
      "alt",
      "value",
      "data-bs-original-title",
    ];
    const isHtmlFragment = typeof element === "string" && element.trim().startsWith("<");
    let rootElement;
    if (isHtmlFragment) {
      const container = document.createElement("div");
      // Native HTML parsing does not support self-closing canvas elements.
      container.innerHTML = element.replace(/<canvas([^>]*)\/>/g, "<canvas$1></canvas>");
      rootElement = container.firstElementChild;
    } else {
      rootElement =
        element instanceof HTMLElement ? element : document.querySelector(element);
    }

    // get mviewer default i18n keys
    var mviewer_default_i18n_keys = [];
    var defaultI18nFile = "mviewer.i18n.json";
    fetch(defaultI18nFile)
      .then((response) => response.json())
      .then(function (dic) {
        mviewer_default_i18n_keys = Object.keys(dic[lang]);

        rootElement?.querySelectorAll("[i18n]").forEach((el) => {
          let is_mviewer_translation = mviewer_default_i18n_keys.includes(
            el.getAttribute("i18n")
          ); // dont show the i18n id in debug mode if the element's translationis provided by mviewer
          let find = false;
          let tr = mviewer.lang[lang](el.getAttribute("i18n"));
          htmlType.forEach((att) => {
            if (el.hasAttribute(att) && tr) {
              el.setAttribute(att, tr);
              find = true;
            }
          });

          var debug_translation = new URLSearchParams(window.location.href)
            .get("debug_translation")
            ?.match(/[a-zA-Z0-9]+/)[0];

          if (!find && el.textContent.indexOf("{{") === -1) {
            if (debug_translation === "true" && !is_mviewer_translation) {
              // debug mode, used to see the generated i18n ids to create the i18n json dictionnary
              // dont show i18n keys for translations already provided by mviewer
              el.textContent = el.getAttribute("i18n");
            } else if (!(tr === el.getAttribute("i18n"))) {
              // if tranlsation exists
              el.textContent = tr;
            } // else do nothing, keep the innertext already there
          }
        });
      });
    rootElement?.querySelectorAll("[data-bs-content]").forEach((el) => {
      const content = document.createElement("div");
      content.innerHTML = el.getAttribute("data-bs-content");
      content.querySelectorAll("[i18n]").forEach((contentEl) => {
        let tr = mviewer.lang[lang](contentEl.getAttribute("i18n"));
        if (contentEl.textContent.indexOf("{{") === -1) {
          contentEl.textContent = tr;
          el.setAttribute("data-bs-content", content.outerHTML);
        }
      });
    });
    var ret = element === "body" ? true : rootElement?.outerHTML;
    return ret;
  };

  var _changeLanguage = function (lang) {
    if (typeof mviewer.lang[lang] === "function") {
      configuration.setLang(lang);
      mviewer.tr = mviewer.lang[lang];
      _elementTranslate("body");
    } else {
      console.log("langue non disponible " + lang);
    }
  };

  var _renderHTMLFromTemplate = function (tpl, data) {
    var result = Mustache.render(tpl, data);
    var lang = configuration.getLang();
    if (lang && mviewer.lang && mviewer.lang[lang]) {
      result = _elementTranslate(result);
    }
    return result;
  };

  var _getWmsSourceParams = function (layerDefinition) {
    var layer =
      layerDefinition && layerDefinition.layer ? layerDefinition.layer : layerDefinition;
    if (!layer || typeof layer.getSource !== "function") {
      return null;
    }
    var source = layer.getSource();
    if (!source || typeof source.getParams !== "function") {
      return null;
    }
    return source.getParams();
  };

  /*
   * Public
   */

  return {
    flash: function (proj, x, y) {
      var source, vector;
      var vectorLayer = _getLayerByName("flash");
      if (!vectorLayer) {
        source = new ol.source.Vector({
          wrapX: false,
        });
        vector = new ol.layer.Vector({
          source: source,
          style: mviewer.featureStyles.crossStyle,
        });
        vector.set("name", "flash");
        _map.addLayer(vector);
        source.on("addfeature", function (e) {
          _flash(e.feature, source);
        });
      } else {
        vector = vectorLayer;
        source = vectorLayer.getSource();
      }
      var geom = new ol.geom.Point(
        utils.transformCoordinateSafe(
          [x, y],
          proj,
          _map.getView().getProjection().getCode()
        )
      );
      var feature = new ol.Feature(geom);
      source.addFeature(feature);
    },

    /**
     * Public Method: setTool
     *
     */

    setTool: function (tool, option) {
      //Deactivate active Tool if new tool is different
      if (mviewer.tools.activeTool && mviewer.tools[mviewer.tools.activeTool]) {
        mviewer.tools[mviewer.tools.activeTool].disable();
      }
      //Activate new tool
      if (mviewer.tools[tool]) {
        mviewer.tools[tool].enable(option);
        mviewer.tools.activeTool = tool;
      }
    },

    /**
     * Public Method: setTool
     *
     */

    unsetTool: function (tool) {
      //Deactivate active Tool
      if (mviewer.tools.activeTool === tool && mviewer.tools[tool]) {
        mviewer.tools[tool].disable();
      }
      //activate getFeatureInfo
      if (tool !== "info") {
        mviewer.tools.info.enable();
        mviewer.tools.activeTool = "info";
      }
    },

    /**
     * Public Method: zoomToInitialExtent
     *
     */

    zoomToInitialExtent: function () {
      _map.getView().setCenter(_center);
      _map.getView().setZoom(_zoom);
    },

    /**
     * Public Method: getActiveBaseLayer
     *
     */

    getActiveBaseLayer: function () {
      var result = null;
      for (var i = 0; i < _backgroundLayers.length; i += 1) {
        var l = _backgroundLayers[i];
        if (l.getVisible()) {
          result = l.get("blid");
          break;
        }
      }
      return result;
    },

    /**
     * Public Method: setActiveBaseLayer
     *
     */

    setBaseLayer: function (baseLayerId) {
      if (
        document.querySelectorAll(".mini").length == 1 &&
        document.querySelectorAll(".no-active").length > 0
      ) {
        mviewer.bgtoogle();
        return;
      }
      var nexid = null;
      for (var i = 0; i < _backgroundLayers.length; i += 1) {
        var l = _backgroundLayers[i];
        if (l.get("blid") === baseLayerId) {
          l.setVisible(true);
          nexid = (i + 1) % _backgroundLayers.length;
        } else {
          l.setVisible(false);
        }
      }
      if (configuration.getConfiguration().baselayers.style === "default") {
        //get the next thumb
        var thumb =
          configuration.getConfiguration().baselayers.baselayer[nexid].thumbgallery;
        var title = configuration.getConfiguration().baselayers.baselayer[nexid].label;
        const backgroundLayersButton = document.querySelector("#backgroundlayersbtn");
        backgroundLayersButton?.style.setProperty(
          "background-image",
          'url("' + thumb + '")'
        );
        if (!configuration.getConfiguration().mobile) {
          backgroundLayersButton?.setAttribute("title", title);
          $("#backgroundlayersbtn").tooltip("dispose").tooltip({
            placement: "left",
            trigger: "hover",
            html: true,
            container: "body",
            template: mviewer.templates.tooltip,
          });
        }
      }
      _backgroundLayers.forEach(function (layer) {
        var opt = configuration.getConfiguration().baselayers.style;
        var elem =
          opt === "gallery"
            ? document.querySelector("#" + layer.get("blid") + "_btn")?.closest("li")
            : document.querySelector("#" + layer.get("blid") + "_btn");
        if (!elem) {
          return;
        }
        if (layer.getVisible()) {
          elem.classList.remove("no-active");
          elem.classList.add("active");
        } else {
          elem.classList.remove("active");
          elem.classList.add("no-active");
        }
      });
      mviewer.bgtoogle();
    },

    /**
     * Public Method: changeLayerOpacity
     *
     */

    changeLayerOpacity: function (id, value) {
      _overLayers[id].opacity = parseFloat(value);
      _overLayers[id].layer.setOpacity(_overLayers[id].opacity);
    },

    /**
     * Public Method: getLayerOpacity
     *
     */

    getLayerOpacity: function (id) {
      return _overLayers[id].layer.getOpacity();
    },

    bgtoogle: function () {
      document
        .querySelectorAll("#backgroundlayerstoolbar-gallery .no-active")
        .forEach((element) => {
          element.hidden = !element.hidden;
        });
      //$("#backgroundlayerstoolbar-gallery .bglt-btn").toggleClass("mini");
    },

    /**
     * Public Method: getLayerMetadata
     *
     */

    getLayerMetadata: function (id) {
      return { url: _overLayers[id].metadata, csw: _overLayers[id].metadatacsw };
    },

    /**
     * Public Method: toggleOverLayer
     *
     */

    toggleOverLayer: function (id) {
      _overLayers[id].checked = !_overLayers[id].checked;
      if (_overLayers[id].checked) {
        _overLayers[id].layer.setVisible(true);
      } else {
        _overLayers[id].layer.setVisible(false);
      }
    },

    reorderLayer: function (layer, newIndex) {
      var layers = _map.getLayers().getArray();
      var oldIndex = layers.indexOf(layer);
      layers.splice(newIndex, 0, layers.splice(oldIndex, 1)[0]);
      _map.render();
      mviewer.orderLegendByMap();
    },

    orderLayer: function (actionMove) {
      if (actionMove.layerRef) {
        var layers = _map.getLayers().getArray();
        var layer = _overLayers[actionMove.layerName];
        var layerRef = _overLayers[actionMove.layerRef];
        var oldIndex = layers.indexOf(layer.layer);
        var refIndex = layers.indexOf(layerRef.layer);
        var newIndex = null;
        if (actionMove.action === "up") {
          newIndex = refIndex + 1;
        } else {
          newIndex = refIndex;
        }
        layers.splice(newIndex, 0, layers.splice(oldIndex, 1)[0]);
        //put overlayFeatureLayer on the top of the map
        if (_overlayFeatureLayer) {
          _map.removeLayer(_overlayFeatureLayer);
          _map
            .getLayers()
            .setAt(_map.getLayers().getArray().length, _overlayFeatureLayer);
        }
        _map.render();
      }
    },

    /**
     * Reorder layers according to layer rank.
     * Rank is define by xml config file input (not by index or toplayer)
     */
    showLayersByAttrOrder: function (layers, reverse) {
      // to keep baseLayer as first map layers
      var baseLayersCount = configuration.getConfiguration().baselayers.baselayer.length;
      let layersByRank = _.mapValues(_.invert(_.invert(layers)), parseInt);
      var ids = reverse ? _.keys(layersByRank).reverse() : _.keys(layersByRank);
      ids.forEach((id, pos) => {
        var layer = _map
          .getLayers()
          .getArray()
          .filter((olLyr) => olLyr.get("mviewerid") === id);
        if (layer.length) mviewer.reorderLayer(layer[0], pos + baseLayersCount);
      });
      // now, order legend items according to map layers order
      mviewer.orderTopLayer();
      mviewer.orderLegendByMap();
    },

    /**
     * Find layer into legend and set new legend position according to map visibility
     * @param {String} layerId
     * @param {Number} position
     */
    setLegendLayerPos: function (layerId, position) {
      if (layerId) {
        var legendItem = document.querySelector(
          `#layers-container>li[data-layerid="${layerId}"]`
        );
        // change layer position into legend
        switch (position) {
          case 0:
            // first element
            document.querySelector("#layers-container")?.prepend(legendItem);
            break;
          default:
            // others
            document
              .querySelectorAll("#layers-container li")
              [position]?.before(legendItem);
            break;
        }
      }
    },

    /**
     * Order layers according to map layers order and visibility
     */
    orderLegendByMap: function () {
      var mviewerLayersId = Object.keys(mviewer.getLayers());
      var mapLayers = mviewer.getMap().getLayers().getArray();
      // get mapLayers and remove them from layers order
      var countBaseLayers = configuration.getConfiguration().baselayers.baselayer.length;
      mapLayers = mapLayers.slice(countBaseLayers);
      // to only get visible layers and layers from themes
      mapLayers = mapLayers.filter(
        (layer) =>
          layer.getVisible() &&
          mviewerLayersId.indexOf(layer.getProperties().mviewerid) > -1
      );
      // only keep id and reverse to get order as we need on map
      mapLayers = mapLayers.map((layer) => layer.getProperties().mviewerid).reverse();

      // filter to only keep layer to show in legend panel
      mapLayers = mapLayers.filter((id) => mviewer.getLayer(id).showintoc !== false);

      // now, we could order legend by map layers only
      const divLayersInLegends = [
        ...document.querySelectorAll("#layers-container > li[data-layerid]"),
      ];

      // only reorder legend if legend's items are fully available
      if (divLayersInLegends.length == mapLayers.length) {
        divLayersInLegends.forEach((li) => {
          const legendLayerId = li.getAttribute("data-layerid");
          mviewer.setLegendLayerPos(legendLayerId, mapLayers.indexOf(legendLayerId));
        });
      }
    },

    /**
     * Return object to identify a given attribute value for each layer
     * @param {String} attr
     */
    getLayersAttribute: function (attr) {
      if (!attr) return;
      var mLayers = Object.keys(mviewer.getLayers());
      mLayers = mLayers.map((m) => [m, mviewer.getLayers()[m][attr]]);
      return Object.fromEntries(mLayers);
    },

    /**
     * Get index param for each layer and order layers according to layer's index
     */
    orderLayerByIndex: function () {
      var layersIndex = _.omitBy(mviewer.getLayersAttribute("index"), _.isNull);
      var ids = _.keys(layersIndex);
      if (!ids.length) return;
      var newOrder = _.keys(_.mapValues(_.invert(_.invert(layersIndex)), parseInt));

      // now we search null index position according to xml
      var rankLayers = mviewer.getLayersAttribute("rank");
      var rankLyrOrder = _.keys(_.mapValues(_.invert(_.invert(rankLayers)), parseInt));
      var rankLyrWithoutindex = rankLyrOrder
        .filter((id) => !newOrder.includes(id))
        .reverse();
      newOrder = newOrder.concat(rankLyrWithoutindex);
      newOrder = newOrder.filter((item) => item); // remove null or undefined
      mviewer.showLayersByAttrOrder(_.mapValues(_.invert(newOrder), parseInt), true);
    },

    /**
     * Get toplayer according to xml order and pass all top layer to the top
     */
    orderTopLayer: function () {
      var topLayers = mviewer.getLayersAttribute("toplayer");
      var topLayersId = Object.keys(topLayers)
        .filter((lyr) => topLayers[lyr])
        .reverse();
      // break if no top layers
      if (!topLayersId.length) return;

      // count base layers
      var countLayers = configuration.getConfiguration().baselayers.baselayer.length;
      // count themes layers
      var themes = configuration.getConfiguration().themes.theme;
      var topLayersByTheme = [];
      themes.forEach((theme) => {
        if (theme.group && theme.group.length) {
          countLayers += theme.group
            .map((d) => d.layer.length)
            .reduce((a, b) => a + b, 0);
          theme.group.forEach((g) => {
            topLayersByTheme = [
              ...topLayersByTheme,
              ...g.layer.filter((x) => x.toplayer === "true"),
            ];
          });
        }
        if (theme.layer && theme.layer.length) {
          countLayers += theme.layer.length;
          topLayersByTheme = [
            ...topLayersByTheme,
            ...theme.layer.filter((x) => x.toplayer === "true"),
          ];
        }
      });
      // get top layers id by xml order
      let topLayersByXmlOrder = topLayersByTheme.reverse().map((l) => l.id);
      // parse top layers by xml order and be sur to dlisplay in this order
      topLayersByXmlOrder.forEach((id) => {
        var layer = mviewer.getLayer(id).layer;

        if (!layer) return; // no top layer to display
        // set first layer over others theme or background layers and before system layers
        mviewer.reorderLayer(layer, countLayers);
      });
    },

    /**
     * Public Method: openStudio
     */
    openStudio: function () {
      // get xml config file
      var configFile = API.config ? API.config : "config.xml";
      // get domain url and clean
      var splitStr = window.location.href.split("?")[0].split("#")[0].split("/");
      splitStr = splitStr.slice(0, splitStr.length - 1).join("/");
      // create absolute config file url
      var url = splitStr + "/" + configFile;
      // send config file to studio
      if (url) {
        window.open(configuration.getConfiguration().application.studio + url, "_blank");
      }
    },

    /**
     * Public Method: setPermalink
     *
     */

    setPermalink: function () {
      var c = _map.getView().getCenter();
      const queriedFeatures = info.getQueriedFeatures ? info.getQueriedFeatures() : [];
      const hasQueryResult =
        typeof info?.hasQueryResult === "function" ? info.hasQueryResult() : false;
      const clickCoords = info.getClickCoordinates ? info.getClickCoordinates() : null;
      const infoPanelVisible =
        document.querySelector("#right-panel")?.classList.contains("active") ||
        document.querySelector("#bottom-panel")?.classList.contains("active") ||
        document.querySelector("#modal-panel")?.classList.contains("show");
      if (
        clickCoords &&
        infoPanelVisible &&
        (hasQueryResult || (queriedFeatures && queriedFeatures.length))
      ) {
        c = clickCoords;
      }
      var linkParams = {};
      if (!API.wmc) {
        linkParams.x = encodeURIComponent(Math.round(c[0]));
        linkParams.y = encodeURIComponent(Math.round(c[1]));
        linkParams.z = encodeURIComponent(_map.getView().getZoom());
        linkParams.l = encodeURIComponent(_getVisibleOverLayers());
      }
      if (
        infoPanelVisible &&
        (hasQueryResult || (queriedFeatures && queriedFeatures.length))
      ) {
        linkParams.query = "true";
      }
      linkParams.lb = encodeURIComponent(this.getActiveBaseLayer());
      if (API.config) {
        linkParams.config = API.config;
      }
      if (API.lang) {
        linkParams.lang = API.lang;
      }
      if (API.wmc) {
        linkParams.wmc = API.wmc;
      }
      linkParams.mode = document.querySelector(
        "input[name=mv-display-mode]:checked"
      )?.value;

      if (API.file) {
        linkParams.file = encodeURIComponent(API.file);
        linkParams.xfield = API?.xfield;
        linkParams.yfield = API?.yfield;
      }

      //Get extra params from API. Params has to begin with c_
      let reg = /^c_(.*)/;
      for (const [key, value] of Object.entries(API)) {
        if (key.match(reg)) {
          linkParams[key] = encodeURIComponent(API[key]);
        }
      }
      // remove calculated params and preserve other incoming URL params (e.g. custom flags) in the shared link
      const excludedKeys = new Set(
        Object.entries({
          x: API.x,
          y: API.y,
          z: API.z,
          l: API.l,
          lb: API.lb,
          config: API.config,
          lang: API.lang,
          wmc: API.wmc,
          mode: API.mode,
          file: API.file,
          xfield: API.xfield,
          yfield: API.yfield,
          query: API.query,
        }).map(([key]) => key)
      );
      for (const [key, value] of Object.entries(API)) {
        if (excludedKeys.has(key)) continue;
        if (linkParams[key] !== undefined) continue;
        linkParams[key] = encodeURIComponent(value);
      }

      function params(data) {
        return Object.keys(data)
          .map((key) => `${key}=${data[key]}`)
          .join("&");
      }

      var url =
        window.location.href.split("#")[0].split("?")[0] + "?" + params(linkParams);
      let urlEmail = `mailto:?&body=` + encodeURIComponent(url);
      let urlLinkedin =
        "https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(url);
      let urlFacebook =
        "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url);
      let urlWhatapp = "https://wa.me/?text=" + encodeURIComponent(url);
      document.getElementById("urlShare__link").value = url;
      document.getElementById("btnShareNewTab").setAttribute("href", url);
      document.getElementById("btnShareEmail").setAttribute("href", urlEmail);
      document.getElementById("btnShareLinkedin").setAttribute("href", urlLinkedin);
      document.getElementById("btnShareWhatapp").setAttribute("href", urlWhatapp);
      document.getElementById("btnShareFacebook").setAttribute("href", urlFacebook);
      document.querySelector("#permaqr").src =
        "https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=" +
        encodeURIComponent(url);
      var urlIframe = `<iframe width="800" height="500" style="border:none;" src="${url}"></iframe>`;
      document.getElementById("urlIframeShare").innerText = urlIframe;
      return url;
    },

    /**
     * Public Method: copyToClipBoard
     *
     */

    copyToClipboard: function (divID) {
      let textContent = document.getElementById(divID).innerText;
      navigator.clipboard.writeText(textContent);
    },

    /**
     * Public Method: getMap
     *
     */

    getMap: function () {
      return _map;
    },

    /**
     * Public Method: init
     *
     */

    init: function () {
      _setVariables();
      _initTranslate();
      _initDisplayMode();
      _initDataList();
      _initVectorOverlay();
      _initSelectOverlay();
      _initSubSelectOverlay();
      search.init(configuration.getConfiguration());
      _initPanelsPopup();
      _initGeolocation();
      _initTools();
      _initShare();
    },

    customLayers: {},

    customControls: {},

    customComponents: {},

    tools: { activeTool: false },

    /**
     * Public Method: popupPhoto
     *
     */

    popupPhoto: function (src) {
      document.querySelector("#imagepopup img").src = src;
      $("#imagepopup").modal("show");
    },

    /**
     * Public Method: zoomToLocation
     * @deprecated use animateToFeature instead
     *
     */

    zoomToLocation: function (x, y, zoom, querymap, srs) {
      if (_sourceOverlay) {
        _sourceOverlay.clear();
      }
      var ptResult = utils.transformCoordinateSafe(
        [x, y],
        srs || "EPSG:4326",
        _projection.getCode()
      );
      if (configuration.getConfiguration().searchparameters) {
        duration = parseInt(configuration.getConfiguration().searchparameters.duration);
        if (!duration) {
          duration = 1000;
        }
        if (configuration.getConfiguration().searchparameters.animate === "true") {
          _map.getView().animate({ center: ptResult, zoom: zoom, duration: duration });
        } else {
          _map.getView().setCenter(ptResult);
          _map.getView().setZoom(zoom);
        }
      } else {
        _map.getView().setCenter(ptResult);
        _map.getView().setZoom(zoom);
      }

      if (querymap) {
        var i = function () {
          var e = {
            coordinate: ptResult,
            pixel: _map.getPixelFromCoordinate(_map.getView().getCenter()),
          };
          info.queryMap(e);
        };
        setTimeout(i, 250);
      }
    },

    /**
     * Public Method: showLocation
     *
     */

    showLocation: function (proj, x, y, showMarker) {
      //marker
      document.querySelector("#mv_marker")?.style.setProperty("display", "none");
      var ptResult = utils.transformCoordinateSafe([x, y], proj, _projection.getCode());
      if (showMarker != false || showMarker === undefined) {
        _marker.setPosition(ptResult);
        document.querySelector("#mv_marker")?.style.removeProperty("display");
      }
      _map.render();
    },

    /**
     * Public Method: highlightFeatures
     *
     */
    highlightFeatures: function (features) {
      _sourceSelectOverlay.clear();
      // note: features from vectortiles provoke error on addFeatures()
      // workaround: exclude them by checking if feature has a getGeometryName() function
      if (features.length > 0 && typeof features[0].getGeometryName === "function") {
        _sourceSelectOverlay.addFeatures(features);
      }
    },

    /**
     * Public Method: highlightSubFeature
     *
     */
    highlightSubFeature: function (feature) {
      _sourceSubSelectOverlay.clear();
      if (feature) {
        _sourceSubSelectOverlay.addFeature(feature);
      }
    },

    /**
     * Public Method: print
     *
     */

    print: function () {},

    /**
     * Public Method: geoloc
     *
     */

    geoloc: function () {
      if (!document.querySelector("#geolocbtn")?.classList.contains("enabled")) {
        document.querySelector("#geolocbtn")?.classList.add("enabled");
        _geolocation.setTracking(true);
        _geolocation.once("change", function (evt) {
          _map.getView().setZoom(18);
        });
        geolocON = _geolocation.on("change", function (evt) {
          coordinates = _geolocation.getPosition();
          _map.getView().setCenter(coordinates);
          iconFeature = new ol.Feature({
            geometry: new ol.geom.Point(coordinates),
          });
          iconFeatureStyle = new ol.style.Style({
            image: new ol.style.Icon({
              src: "img/legend/hiking_custom.png",
            }),
          });
          iconFeature.setStyle(iconFeatureStyle);

          var accuracyFeature = new ol.Feature();
          accuracyFeature.setGeometry(_geolocation.getAccuracyGeometry());
          _sourceGeolocation.clear();
          _sourceGeolocation.addFeature(iconFeature);
          _sourceGeolocation.addFeature(accuracyFeature);
        });
      } else {
        document.querySelector("#geolocbtn")?.classList.remove("enabled");
        _geolocation.setTracking(false);
        _sourceGeolocation.clear();
      }
    },

    /**
     * Public Method: geoloc
     *
     */

    northRotate: function () {
      //_map.getView().setRotation(0);
      _map.getView().animate({ rotation: 0 });
    },

    /**
     * Public Method: hideLocation
     *
     */

    hideLocation: function () {
      _sourceSelectOverlay.clear();
      _sourceSubSelectOverlay.clear();
      document.querySelector("#mv_marker")?.style.setProperty("display", "none");
    },

    /**
     * Public Method: sendToGeorchestra
     *
     */

    sendToGeorchestra: function () {
      var params = {
        services: [],
        layers: [],
      };
      Object.values(_overLayers).forEach(function (layer) {
        if (layer.layer.getVisible()) {
          var layername = layer.id;
          params.layers.push({
            layername: layername,
            owstype: "WMS",
            owsurl: layer.url,
          });
        }
      });
      if (params.layers.length > 0) {
        document.querySelector("#georchestraFormData").value = JSON.stringify(params);
        document.querySelector("#georchestraForm").submit();
      }
    },

    /**
     * Public Method: mapShare
     *
     */

    mapShare: function () {
      var myurl = this.setPermalink();
    }, // fin function tools toolbar

    /**
     * Public Method: setLoginInfo
     *
     */

    setLoginInfo: function (ctx) {
      var _layer_id = ctx.id.split("#")[1];
      var _service_url = mviewer.getLayers()[_layer_id].url;
      var isApiKey = mviewer.getLayers()[_layer_id].secure === "apikey";
      document.querySelector("#service-url").value = _service_url;
      document.querySelector("#layer-id").value = _layer_id;
      document.querySelector("#login-credentials").style.display = isApiKey ? "none" : "";
      document.querySelector("#api-key-group").style.display = isApiKey ? "" : "none";
      document.querySelector("#pass").value = "";
      // API key authentication is stored for the session and prefilled when available.
      if (isApiKey) {
        document.querySelector("#api-key").value =
          sessionStorage.getItem(`${_service_url}:api-key`) || "";
      } else if (sessionStorage.getItem(_service_url)) {
        // basic auth case, we store user:pass in sessionStorage
        document.querySelector("#user").value = sessionStorage
          .getItem(_service_url)
          .split(":")[0];
      }
    },

    /**
     *
     * @param {object} layer mviewer layer
     * @returns
     */
    activeCalendar: (layerid, options) => {
      $("#" + layerid + "-layer-timefilter")
        .closest("div")
        .append('<span class="input-group-text"><i class="ri-calendar-line"></i></span>');
      $("#" + layerid + "-layer-timefilter").datepicker(options);
    },
    /**
     * Public Method: add Layer in legend
     *
     */
    addLayer: function (layer) {
      if (!layer || !layer.showintoc) {
        return;
      }
      if (layer.exclusive) {
        //remove previous exclusive layer if exists
        if (_exclusiveLayer) {
          var el = document.querySelector(
            ".mv-layer-details[data-layerid='" + _exclusiveLayer + "']"
          );
          if (el) {
            mviewer.removeLayer(el);
          }
        }
        _exclusiveLayer = layer.layerid;
      }
      var classes = ["list-group-item", "mv-layer-details"];
      if (!layer.toplayer) {
        classes.push("draggable");
      } else {
        classes.push("toplayer");
      }

      var view = {
        cls: classes.join(" "),
        layerid: layer.layerid,
        title: layer.title,
        opacity: layer.opacity,
        crossorigin: layer.crossorigin,
        legendurl: layer.legendurl,
        attribution: layer.attribution,
        modifiedDate: layer.modifiedDate,
        metadata: layer.metadata,
        tooltipControl: false,
        styleControl: false,
        attributeControl: false,
        timeControl: false,
        sensorthings: layer.type === "sensorthings",
      };

      if (layer.type === "customlayer" && layer.tooltip) {
        view.tooltipControl = true;
      }
      if (
        layer.styles &&
        layer.styles.split(",").length > 1 &&
        layer.stylesalias &&
        layer.stylesalias.split(",").length > 1
      ) {
        view.styleControl = true;
        var styles = [];
        layer.styles.split(",").forEach(function (style, i) {
          styles.push({ style: style, label: layer.stylesalias.split(",")[i] });
        });
        view.styles = styles;
        view.styleTitle = layer.styletitle;
      }

      if (
        layer.attributefilter &&
        layer.attributevalues != "undefined" &&
        layer.attributefield != "undefined"
      ) {
        view.attributeControl = true;
        view.attributeLabel = layer.attributelabel;
        var options = [];
        if (layer.attributefilterenabled === false) {
          options.push({ label: "Par défaut", attribute: "all" });
        }
        layer.attributevalues.forEach(function (attribute) {
          options.push({ label: attribute, attribute: attribute });
        });
        view.attributes = options;
      }

      if (layer.timefilter) {
        view.timeControl = true;
      }

      if (layer.secure) {
        view.secure = layer.secure === "true" ? "global" : layer.secure;
        if (layer.secure == "layer" || layer.secure == "apikey") view.secure_layer = true;
      }

      // The layer template contains a self-closing canvas. Unlike jQuery's HTML
      // parser, the native parser treats it as an open canvas and nests the legend image.
      const layerControlHtml = _renderHTMLFromTemplate(
        mviewer.templates.layerControl,
        view
      ).replace(/<canvas([^>]*)\/>/g, "<canvas$1></canvas>");
      const itemFragment = document
        .createRange()
        .createContextualFragment(layerControlHtml);
      const item = itemFragment.firstElementChild;
      if (
        layer.customcontrol &&
        mviewer.customControls[layer.layerid] &&
        mviewer.customControls[layer.layerid].form
      ) {
        item
          .querySelector(".mv-custom-controls")
          ?.insertAdjacentHTML("beforeend", mviewer.customControls[layer.layerid].form);
      }

      if (_topLayer && document.querySelector("#layers-container .toplayer")) {
        const topLayers = document.querySelectorAll("#layers-container .toplayer");
        topLayers[topLayers.length - 1]?.after(item);
      } else {
        document.querySelector("#layers-container")?.prepend(item);
      }

      //Dynamic vector Legend
      if (
        layer.vectorlegend &&
        mviewer.customLayers[layer.layerid] &&
        mviewer.customLayers[layer.layerid].legend
      ) {
        _drawVectorLegend(
          layer.layerid,
          mviewer.customLayers[layer.layerid].legend.items
        );
      }

      //Dynamic vector Legend
      if (layer.vectorlegend && layer.legend && layer.legend.items) {
        _drawVectorLegend(layer.layerid, layer.legend.items);
      }

      if (layer.sld && ["csv", "geojson", "kml", "cluster"].includes(layer.type)) {
        _drawVectorLegend(layer.layerid);
      }

      _setLayerScaleStatus(layer, _calculateScale(_map.getView().getResolution()));
      _setLayerLegend(layer, _calculateScale(_map.getView().getResolution()));
      $("#" + layer.layerid + "-layer-opacity").slider({});
      $("#" + layer.layerid + "-layer-summary").popover({
        container: "body",
        html: true,
        title: "",
        html: true,
        content: layer.summary,
      });
      if (layer.attributefilterenabled === true) {
        //Activate  CQL for this layer
      }
      //Time Filter
      //Time Filter slider and slider-range
      if (
        layer.timefilter &&
        (layer.timecontrol === "slider" || layer.timecontrol === "slider-range")
      ) {
        var ticks_labels;
        var ticks;
        var slider_options;
        var default_values;
        var onSliderChange;
        if (layer.timevalues) {
          ticks_labels = layer.timevalues;
          ticks = _createPseudoTicks(layer.timevalues);
          if (layer.timecontrol === "slider") {
            default_value = parseInt(ticks_labels[ticks_labels.length - 1]);
            document
              .querySelectorAll(
                ".mv-time-player-selection[data-layerid='" + layer.layerid + "']"
              )
              .forEach((element) => {
                element.textContent = default_value;
              });
          } else if (layer.timecontrol === "slider-range") {
            default_value = [0, layer.timevalues.length - 1];
            //Set wms filter to see all data and not only the last
            var range = [
              parseInt(layer.timevalues[0]),
              parseInt(layer.timevalues[layer.timevalues.length - 1]),
            ];
            wms_timefilter = range.join("/");
            mviewer.setLayerTime(layer.layerid, wms_timefilter);
          }

          slider_options = {
            value: default_value,
            tooltip: "show",
            tooltip_position: "bottom",
            ticks_labels: ticks_labels,
            ticks: ticks,
            step: 1,
            formatter: function (val) {
              var value;
              if (Array.isArray(val)) {
                if (val[0] === val[1]) {
                  value = parseInt(ticks_labels[val[0]]);
                } else {
                  value = [
                    parseInt(ticks_labels[val[0]]),
                    parseInt(ticks_labels[val[1]]),
                  ];
                }
              } else {
                value = parseInt(ticks_labels[val]);
              }
              return value;
            },
          };

          onSliderChange = function (data) {
            var wms_timefilter;
            if (Array.isArray(data.value.newValue)) {
              wms_timefilter = [
                parseInt(ticks_labels[data.value.newValue[0]]),
                parseInt(ticks_labels[data.value.newValue[1]]),
              ].join("/");
            } else {
              wms_timefilter = parseInt(ticks_labels[data.value.newValue]);
            }
            mviewer.setLayerTime(layer.layerid, wms_timefilter);
          };
        } else if (layer.timemin && layer.timemax) {
          default_value = parseInt(layer.timemax);
          ticks_labels = [layer.timemin];
          ticks = [parseInt(layer.timemin)];
          for (var i = parseInt(layer.timemin) + 1; i < parseInt(layer.timemax); i++) {
            ticks_labels.push("");
            ticks.push(i);
          }
          ticks_labels.push(layer.timemax);
          ticks.push(parseInt(layer.timemax));

          slider_options = {
            min: parseInt(layer.timemin),
            max: parseInt(layer.timemax),
            step: 1,
            value: default_value,
            tooltip: "show",
            tooltip_position: "bottom",
            ticks_labels: ticks_labels,
            ticks: ticks,
          };

          onSliderChange = function (data) {
            mviewer.setLayerTime(layer.layerid, data.value.newValue);
          };
        }
        //slider && slider-range

        $("#" + layer.layerid + "-layer-timefilter")
          .addClass("mv-slider-timer")
          .slider(slider_options);
        $("#" + layer.layerid + "-layer-timefilter")
          .slider()
          .on("change", onSliderChange);
        if (ticks_labels.length > 7) {
          $("#" + layer.layerid + "-layer-timefilter")
            .closest(".form-group")
            .find(".slider-tick-label")
            .addClass("mv-time-vertical");
        }

        if (layer.timecontrol === "slider") {
          //Activate the time player
          document
            .querySelectorAll('.mv-time-player[data-layerid="' + layer.layerid + '"]')
            .forEach((control) =>
              control.addEventListener("click", (event) => {
                const ctrl = event.currentTarget;
                ctrl.classList.toggle("active");
                if (ctrl.classList.contains("active")) {
                  mviewer.playLayerTime(ctrl.getAttribute("data-layerid"), ctrl);
                }
              })
            );

          // slider-range
        } else if (layer.timecontrol === "slider-range") {
          $("#" + layer.layerid + "-layer-timefilter")
            .closest(".form-group")
            .removeClass("form-group-timer")
            .addClass("form-group-timer-range");
          //Remove time player
          document
            .querySelectorAll('.mv-time-player[data-layerid="' + layer.layerid + '"]')
            .forEach((element) => element.remove());
        } else {
          //Remove time player
          document
            .querySelectorAll('.mv-time-player[data-layerid="' + layer.layerid + '"]')
            .forEach((element) => element.remove());
        }
      }

      //Time Filter calendar
      if (layer.timefilter && layer.timecontrol === "calendar") {
        let getCapRequestUrl = getCapUrl(layer.url);
        // get dates values
        let datesToDisplay = [];
        let monthToDisplay = [];
        // format to compare dates steps
        let monthFormat = "MM/YYYY";
        let dayFormat = "DD/MM/YYYY";
        var options = {
          format: "yyyy-mm-dd",
          language: "fr",
          todayHighlight: true,
          minViewMode: 0,
          autoclose: true,
        };

        // will only display available month and dates
        if (layer.timeshowavailable) {
          options.beforeShowDay = (v) => {
            const isDayEnabled = datesToDisplay.includes(moment(v).format(dayFormat));
            return { enabled: isDayEnabled };
          };
          options.beforeShowMonth = (d) => {
            const isMonthEnabled = monthToDisplay.includes(moment(d).format(monthFormat));
            return { enabled: isMonthEnabled };
          };
          const lyrToFind = layer.layername;
          fetch(getCapRequestUrl)
            .then((x) => x.text())
            .then((z) => {
              const reader = new ol.format.WMSCapabilities();
              const capa = reader.read(z);
              const layer = _.find(_.get(capa, "Capability.Layer.Layer"), [
                "Name",
                lyrToFind,
              ]);
              const timeValues = _.find(layer.Dimension, [
                "name",
                "time",
              ])?.values?.split?.(",");
              datesToDisplay = _.uniq(
                timeValues.map((time) => moment(time).format(dayFormat))
              );
              monthToDisplay = _.uniq(
                timeValues.map((time) => moment(time).format(monthFormat))
              );
            });
        }
        if (layer.timemin && layer.timemax) {
          options.startDate = new Date(layer.timemin);
          options.endDate = new Date(layer.timemax);
        }

        switch (layer.timeinterval) {
          case "year":
            options.minViewMode = 2;
            options.format = "yyyy";
            break;
          case "month":
            options.format = "yyyy-mm";
            options.startView = 1;
            options.minViewMode = 1;
            options.maxViewMode = 2;
            break;
          default:
            break;
        }
        $("#" + layer.layerid + "-layer-timefilter")
          .addClass("mv-calendar-timer")
          .addClass("form-control")
          .wrap('<div class="input-group input-group-sm my-2 date"></div>');

        $("#" + layer.layerid + "-layer-timefilter");

        $("#" + layer.layerid + "-layer-timefilter")
          .closest("div")
          .append(
            '<span class="input-group-text"><i class="ri-calendar-line"></i></span>'
          );
        $("#" + layer.layerid + "-layer-timefilter").datepicker(options);
        $("#" + layer.layerid + "-layer-timefilter").on("change", function (data, cc) {
          mviewer.setLayerTime(layer.layerid, data.currentTarget.value);
        });
      }
      //End Time filter
      if (document.querySelectorAll("#layers-container li").length > 1) {
        //set Layer to top on the map
        var actionMove = {
          layerName: layer.layerid,
          layerRef: document
            .querySelector("#layers-container li[data-layerid='" + layer.layerid + "']")
            ?.nextElementSibling?.getAttribute("data-layerid"),
          action: "up",
        };

        mviewer.orderLayer(actionMove);
      }
      var oLayer = _overLayers[layer.layerid];
      oLayer.layer.setVisible(true);
      //Only for second and more loads
      var sourceParams = _getWmsSourceParams(oLayer);
      var activeFilter = mviewer.getWmsFilterExpression(oLayer, sourceParams);
      if (oLayer.attributefilter && activeFilter) {
        var activeAttributeValue = null;
        if (activeFilter.trim().charAt(0) === "<") {
          activeAttributeValue = getOgcFilterLiteralValue(
            activeFilter,
            oLayer.wildcardpattern
          );
        } else {
          var wildcard = (oLayer.wildcardpattern || "%value%").split("value")[0];
          var reg = new RegExp(wildcard + "|'", "g");
          var parts = activeFilter.split(oLayer.attributeoperator);
          if (parts.length > 1) {
            activeAttributeValue = parts[1].replace(reg, "").trim();
          }
        }
        var selectCtrl = document.querySelector(
          "#" + layer.layerid + "-attributes-selector"
        );
        if (!activeAttributeValue && selectCtrl) {
          activeAttributeValue = selectCtrl.options[selectCtrl.selectedIndex].value;
        }
        if (activeAttributeValue) {
          var optionEl = document.querySelector(
            "#" +
              layer.layerid +
              "-attributes-selector option[value='" +
              activeAttributeValue +
              "']"
          );
          if (optionEl) optionEl.selected = true;
          var activeLabel = optionEl?.getAttribute("label") || activeAttributeValue;
          document.querySelector(
            '.mv-layer-details[data-layerid="' +
              layer.layerid +
              '"] .layerdisplay-subtitle .selected-attribute span'
          ).textContent = activeLabel;
        }
      }

      var activeStyle = false;
      if (
        oLayer.type === "wms" &&
        !oLayer.xyz &&
        sourceParams &&
        sourceParams["STYLES"]
      ) {
        activeStyle = sourceParams["STYLES"];
        var refStyle = activeStyle;
        //update legend image if nec.
        var res = mviewer.getMap().getView().getResolution();
        var ppi = 25.4 / 0.28;
        var scale = (res * ppi) / 0.0254;
        if (layer.scale && scale >= layer.scale.min && scale <= layer.scale.max) {
          var legendUrl = _getlegendurl(layer);
          document.querySelector("#legend-" + layer.layerid).src = legendUrl;
        }
      }
      if (oLayer.styles) {
        var selectCtrl = document.querySelector("#" + layer.layerid + "-styles-selector");
        if (activeStyle) {
          var selectedStyle = document.querySelector(
            "#" +
              layer.layerid +
              "-styles-selector option[value*='" +
              activeStyle.split("@")[0] +
              "']"
          );
          if (selectedStyle) selectedStyle.selected = true;
        }
        document.querySelector(
          '.mv-layer-details[data-layerid="' +
            layer.layerid +
            '"] .layerdisplay-subtitle .selected-sld span'
        ).textContent = selectCtrl.options[selectCtrl.selectedIndex].label;
      } else {
        document
          .querySelector(
            '.mv-layer-details[data-layerid="' +
              layer.layerid +
              '"] .layerdisplay-subtitle .selected-sld'
          )
          ?.remove();
      }

      if (!oLayer.attributefilter) {
        document
          .querySelector(
            '.mv-layer-details[data-layerid="' +
              layer.layerid +
              '"] .layerdisplay-subtitle .selected-attribute'
          )
          ?.remove();
      }
      if (!oLayer.attributefilter && !oLayer.styles) {
        document
          .querySelector(
            '.mv-layer-details[data-layerid="' +
              layer.layerid +
              '"] .layerdisplay-subtitle'
          )
          ?.remove();
      }

      var li = document.querySelector(
        ".mv-nav-item[data-layerid='" + layer.layerid + "']"
      );
      li.querySelector("a span")?.classList.replace("mv-unchecked", "mv-checked");
      li.querySelector("input").value = true;
      // activate custom controls
      if (layer.customcontrol && mviewer.customControls[layer.layerid]) {
        mviewer.customControls[layer.layerid].init();
      }
      if (layer.type === "customlayer" && layer.tooltip && layer.tooltipenabled) {
        info.toggleTooltipLayer(
          document.querySelector('.layer-tooltip[data-layerid="' + layer.layerid + '"]')
        );
      }
      if (layer.expanded) {
        this.toggleLayerOptions(
          document.querySelector(
            '.mv-layer-details[data-layerid="' + layer.layerid + '"]'
          )
        );
      }
      document.querySelector("#legend")?.classList.remove("empty");
      if (
        configuration.getConfiguration().application.togglealllayersfromtheme === "true"
      ) {
        var newStatus = _getThemeStatus(layer.theme);
        _setThemeStatus(layer.theme, newStatus);
      }
      mviewer.orderTopLayer();
      mviewer.orderLegendByMap();
      // display layer with permalink params
      oLayer.layer.getSource().refresh();
      // create tooltip for this layer legend UI
      _initTooltip();
    },
    removeLayer: function (el) {
      var item;
      if (!el.matches("li")) {
        item = el.closest("li");
      } else {
        item = el;
      }
      var layerid = item.getAttribute("data-layerid");
      var layer = _overLayers[layerid];
      item.remove();
      layer.layer.setVisible(false);
      var li = document.querySelector(".mv-nav-item[data-layerid='" + layerid + "']");
      li.querySelector("a span")?.classList.replace("mv-checked", "mv-unchecked");
      li.querySelector("input").value = false;
      // deactivate custom controls
      if (layer.customcontrol && mviewer.customControls[layer.layerid]) {
        mviewer.customControls[layer.layerid].destroy();
      }
      //Remove Layer infos in info panels
      mviewer.removeLayerInfo(layer.layerid);
      //check if layers-container is empty
      if (!document.querySelector("#layers-container .list-group-item")) {
        document.querySelector("#legend")?.classList.add("empty");
      }
      if (
        configuration.getConfiguration().application.togglealllayersfromtheme === "true"
      ) {
        var newStatus = _getThemeStatus(layer.theme);
        _setThemeStatus(layer.theme, newStatus);
      }
      // clear tooltip
      document.querySelectorAll(".mv-tooltip").forEach((element) => element.remove());
    },
    removeAllLayers: function () {
      document
        .querySelectorAll("#layers-container .list-group-item")
        .forEach((item) => mviewer.removeLayer(item));
    },
    toggleLayer: function (el) {
      var li = el.closest("li");
      if (li.querySelector("input").value === "false") {
        mviewer.addLayer(_overLayers[li.dataset.layerid]);
      } else {
        mviewer.removeLayer(
          document.querySelector(
            ".mv-layer-details[data-layerid='" + li.dataset.layerid + "']"
          )
        );
      }
    },
    toggleMenu: function (transition) {
      if (transition) {
        document
          .querySelectorAll("#wrapper, #sidebar-wrapper, #page-content-wrapper")
          .forEach((element) => element.classList.remove("notransition"));
      } else {
        document
          .querySelectorAll("#wrapper, #sidebar-wrapper, #page-content-wrapper")
          .forEach((element) => element.classList.add("notransition"));
      }
      document.querySelector("#wrapper")?.classList.toggle("toggled-2");
      document
        .querySelectorAll("#menu-toggle-2,.menu-toggle")
        .forEach((element) => element.classList.toggle("closed"));
      document.querySelectorAll("#menu ul").forEach((element) => {
        element.style.display = "none";
      });
    },

    toggleLegend: function () {
      document.querySelector("#legend")?.classList.toggle("active");
    },
    toggleParameter: function (li) {
      var span = li.querySelector("span");
      var parameter = false;
      if (span.classList.contains("mv-unchecked")) {
        span.classList.replace("mv-unchecked", "mv-checked");
        parameter = true;
      } else {
        span.classList.replace("mv-checked", "mv-unchecked");
      }
      switch (li.id) {
        case "param_search_bbox":
          _searchparams.bbox = parameter;
          break;
        case "param_search_localities":
          _searchparams.localities = parameter;
          break;
        case "param_search_features":
          _searchparams.features = parameter;
          break;
      }
    },
    toggleLayerOptions: function (el) {
      const layerOptions = el.closest("li")?.querySelector(".mv-layer-options");
      if (layerOptions) {
        utils.slideToogle(layerOptions);
      }
      //hack slider js
      $(el).closest("li").find(".mv-slider-timer").slider("relayout");
      const stateIcon = el.querySelector("i.state-icon");
      if (stateIcon?.classList.contains("ri-arrow-down-line")) {
        stateIcon.classList.replace("ri-arrow-down-line", "ri-arrow-up-line");
      } else {
        stateIcon?.classList.replace("ri-arrow-up-line", "ri-arrow-down-line");
      }
    },

    setLayerStyle: function (layerid, style, selectCtrl) {
      var _layerDefinition = _overLayers[layerid];
      var styleRef = style;
      var _source = _layerDefinition.layer.getSource();
      var sourceParams = _getWmsSourceParams(_layerDefinition);
      if (!sourceParams || typeof _source.updateParams !== "function") {
        return;
      }
      if (_layerDefinition.attributefilter && _layerDefinition.attributestylesync) {
        //Récupère la valeur active de la liste déroulante
        //var attributeValue = $("#"+ layerid + "-attributes-selector").val();
        var attributeValue = "all";
        var styleBase = style.split("@")[0];
        var selectCtrl = document.querySelector("#" + layerid + "-attributes-selector");
        if (selectCtrl && selectCtrl.selectedIndex >= 0) {
          attributeValue = selectCtrl.options[selectCtrl.selectedIndex].value;
        } else {
          var activeFilter = mviewer.getWmsFilterExpression(
            _layerDefinition,
            sourceParams
          );
          if (activeFilter) {
            if (activeFilter.trim().charAt(0) === "<") {
              attributeValue = getOgcFilterLiteralValue(
                activeFilter,
                _layerDefinition.wildcardpattern
              );
            } else {
              var parts = activeFilter.split(
                " " + _layerDefinition.attributeoperator + " "
              );
              if (parts.length > 1) {
                attributeValue = parts[1].replace(/\'/g, "");
              }
            }
          }
        }
        if (!attributeValue) {
          attributeValue = "all";
        }
        if (attributeValue != "all") {
          style = [styleBase, "@", attributeValue.toLowerCase().sansAccent()].join("");
        }
      }
      if (_layerDefinition.sld) {
        if (!/.(sld|SLD)$/.test(style)) {
          style += ".sld";
        }
        sourceParams["SLD"] = style;
        _layerDefinition.sld = style;
      } else {
        sourceParams["STYLES"] = style;
        _layerDefinition.style = style;
      }
      _source.updateParams({ dc: new Date().valueOf() });
      _source.changed();
      var styleLabel = selectCtrl
        .querySelector(
          "option[value='" + styleBase + "'], option[value='" + styleRef + "']"
        )
        ?.getAttribute("label");
      document.querySelector(
        '.mv-layer-details[data-layerid="' +
          layerid +
          '"] .layerdisplay-subtitle .selected-sld span'
      ).textContent = styleLabel;
      var legendUrl = _getlegendurl(_layerDefinition);
      const legend = document.querySelector("#legend-" + layerid);
      legend.style.opacity = 0;
      legend.addEventListener(
        "load",
        () => {
          legend.style.opacity = 1;
        },
        { once: true }
      );
      legend.src = legendUrl;
      document
        .querySelectorAll('.mv-nav-item[data-layerid="' + layerid + '"]')
        .forEach((element) => {
          element.setAttribute("data-legendurl", legendUrl);
          element.dataset.legendurl = legendUrl;
        });
    },

    getWmsFilterParamKey: function (layerDefinition) {
      return getWmsFilterParamKey(layerDefinition);
    },

    buildWmsFilterParamValue: function (layerDefinition, filterExpression) {
      return buildWmsFilterParamValue(layerDefinition, filterExpression);
    },

    getWmsFilterExpression: function (layerDefinition, params) {
      return getWmsFilterExpression(layerDefinition, params);
    },

    setWmsFilterParam: function (layerDefinition, params, filterExpression) {
      setWmsFilterParam(layerDefinition, params, filterExpression);
    },

    setLayerAttribute: function (layerid, attributeValue, selectCtrl) {
      var _layerDefinition = _overLayers[layerid];
      var _source = _layerDefinition.layer.getSource();
      var sourceParams = _getWmsSourceParams(_layerDefinition);
      if (!sourceParams || typeof _source.updateParams !== "function") {
        return;
      }
      if (attributeValue === "all") {
        updateOgcSourceWithFilter(null, _source);
      } else {
        var operator = _layerDefinition.attributeoperator;
        var ogcOperator = null;
        if (operator == "=") {
          ogcOperator = "EqualTo";
        } else if (operator == "like") {
          ogcOperator = "isLike";
        } else if (operator == "<") {
          ogcOperator = "lessThan";
        } else if (operator == ">") {
          ogcOperator = "GreatherThan";
        } else if (operator == "<=") {
          ogcOperator = "LessThanOrEqualTo";
        } else if (operator == ">=") {
          ogcOperator = "GreaterThanOrEqualTo";
        } else if (operator == "!=" || operator == "<>") {
          ogcOperator = "NotEqualTo";
        }
        if (ogcOperator) {
          var filterDefinition = {
            operator: ogcOperator,
            field: _layerDefinition.attributefield,
            value: attributeValue,
          };
          if (ogcOperator === "isLike") {
            var pattern = _layerDefinition.wildcardpattern || "%value%";
            filterDefinition.pattern = pattern.replace("value", attributeValue);
          }
          var ogcFilter = buildOgcFilter(filterDefinition);
          updateOgcSourceWithFilter(ogcFilter, _source);
        }
      }
      if (_layerDefinition.attributestylesync) {
        //need update legend ad style applied to the layer
        var currentStyle;
        var newStyle;
        if (_layerDefinition.sld) {
          currentStyle = _layerDefinition.sld;
        } else {
          currentStyle = _layerDefinition.style;
        }
        //Respect this convention in sld naming : stylename@attribute eg style1@departement plus no accent no Capitale.
        if (attributeValue != "all") {
          newStyle = [
            currentStyle.split("@")[0],
            "@",
            attributeValue.sansAccent().toLowerCase(),
          ].join("");
        } else {
          newStyle = currentStyle.split("@")[0];
        }
        if (_layerDefinition.sld) {
          newStyle += ".sld";
          sourceParams["SLD"] = newStyle;
          _layerDefinition.sld = newStyle;
        } else {
          sourceParams["STYLES"] = newStyle;
          _layerDefinition.style = newStyle;
        }
        var legendUrl = _getlegendurl(_layerDefinition);
        const legend = document.querySelector("#legend-" + layerid);
        legend.style.opacity = 0;
        legend.addEventListener(
          "load",
          () => {
            legend.style.opacity = 1;
          },
          { once: true }
        );
        legend.src = legendUrl;
        document
          .querySelectorAll('.mv-nav-item[data-layerid="' + layerid + '"]')
          .forEach((element) => {
            element.setAttribute("data-legendurl", legendUrl);
            element.dataset.legendurl = legendUrl;
          });
      }
      _source.updateParams({ dc: new Date().valueOf() });
      if (typeof _source.refresh === "function") {
        _source.refresh();
      }
      _source.changed();
      document.querySelector(
        '.mv-layer-details[data-layerid="' +
          layerid +
          '"] .layerdisplay-subtitle .selected-attribute span'
      ).textContent = selectCtrl.options[selectCtrl.selectedIndex].label;
    },

    setLayerTime: function (layerid, filter_time) {
      //Fix me
      var str = filter_time.toString();
      var test = str.length;
      switch (test) {
        case 6:
          filter_time = str.substr(0, 4) + "-" + str.substr(4, 2);
          break;
        case 8:
          filter_time =
            str.substr(0, 4) + "-" + str.substr(4, 2) + "-" + str.substr(6, 2);
          break;
        default:
          filter_time = filter_time;
      }
      var _layerDefinition = _overLayers[layerid];
      var _source = _layerDefinition.layer.getSource();
      var sourceParams = _getWmsSourceParams(_layerDefinition);
      if (!sourceParams || typeof _source.updateParams !== "function") {
        return;
      }
      sourceParams["TIME"] = filter_time;
      document
        .querySelectorAll(".mv-time-player-selection[data-layerid='" + layerid + "']")
        .forEach((element) => {
          element.textContent = "Patientez...";
        });
      var key = _source.on("imageloadend", function () {
        ol.Observable.unByKey(key);
        document
          .querySelectorAll(".mv-time-player-selection[data-layerid='" + layerid + "']")
          .forEach((element) => {
            element.textContent = filter_time;
          });
      });
      _source.changed();

      if (_source.hasOwnProperty("tileClass")) {
        _source.updateParams({ ol3_salt: Math.random() });
      }
    },

    playLayerTime: function (layerid, ctrl) {
      var t = $("#" + layerid + "-layer-timefilter");
      var timevalues = _overLayers[layerid].timevalues;
      var animation;
      t.slider({ tooltip: "always" }).slider("refresh");

      function play() {
        if (
          ctrl.classList.contains("active") &&
          $("#" + layerid + "-layer-timefilter").length > 0
        ) {
          var nextvalue = (t.slider("getValue") + 1) % timevalues.length;
          t.slider("setValue", nextvalue, true, true);
        } else {
          t.slider({ tooltip: "show" }).slider("refresh");
          clearInterval(animation);
        }
      }
      animation = setInterval(play, 2000);
    },

    setInfoPanelTitle: function (el, panel, new_i18n) {
      // default
      var layer_picker_container_selector = "#sidebar-wrapper";
      // mobile
      if (configuration.getConfiguration().mobile) {
        layer_picker_container_selector = "#thematic-modal";
      }

      layer_picker_container = document.querySelector(layer_picker_container_selector);

      if (!layer_picker_container) {
        throw new Error("sidebar-wrapper not found");
      }
      // get the corresponding layer from i18n id
      const layerTitleElements = layer_picker_container.querySelectorAll(
        `[i18n="${new_i18n}"]`
      );
      if (layerTitleElements.length > 1) {
        throw new Error("same i18n id has been used in more than one layer");
      } else if (layerTitleElements.length === 0) {
        throw new Error("No element found with the given i18n id");
      }

      var title = layerTitleElements[0].textContent;
      document.querySelector("#" + panel + " .mv-header h6").textContent = title;

      // also update the panel's title's i18n attribute
      if (new_i18n) {
        document
          .querySelector("#" + panel + " .mv-header h6")
          .setAttribute("i18n", new_i18n);
      }

      // update the title of the element and its parent too
      el.parentElement?.setAttribute("title", title);
      el.setAttribute("data-original-title", title);
      el.setAttribute("title", title);
    },

    nextBackgroundLayer: function () {
      //Get activeLayer
      var id = 0;
      for (var i = 0; i < _backgroundLayers.length; i += 1) {
        var l = _backgroundLayers[i];
        if (l.getVisible()) {
          id = i;
          break;
        }
      }
      var nexid = (id + 1) % _backgroundLayers.length;
      var i, ii;
      for (i = 0, ii = _backgroundLayers.length; i < ii; ++i) {
        _backgroundLayers[i].set("visible", i == nexid);
      }
      nexid = (nexid + 1) % _backgroundLayers.length;
      //get the next thumb
      var thumb =
        configuration.getConfiguration().baselayers.baselayer[nexid].thumbgallery;
      var title = configuration.getConfiguration().baselayers.baselayer[nexid].label;
      document.querySelector("#backgroundlayersbtn").style.backgroundImage =
        'url("' + thumb + '")';
      if (!configuration.getConfiguration().mobile) {
        document
          .querySelector("#backgroundlayersbtn")
          .setAttribute("data-bs-original-title", title);
        $("#backgroundlayersbtn").tooltip("hide").tooltip({
          placement: "top",
          trigger: "hover",
          html: true,
          container: "body",
          template: mviewer.templates.tooltip,
        });
      }
    },

    /**
     * Public Method: getLayer
     *
     */

    getLayer: function (idlayer) {
      return _overLayers[idlayer];
    },

    removeLayerInfo: function (layerid) {
      var tab = document.querySelector('.nav-tabs li[data-layerid="' + layerid + '"]');

      _sourceSelectOverlay.getFeatures().forEach((feature) => {
        if (feature.get("mviewerid") === layerid) {
          _sourceSelectOverlay.removeFeature(feature);
          _sourceSubSelectOverlay.getFeatures().forEach((subFeature) => {
            if (feature.ol_uid === subFeature.ol_uid) {
              _sourceSubSelectOverlay.removeFeature(subFeature);
            }
          });
        }
      });
      // remove layer from infoLayers
      _infoLayers = _infoLayers.filter((infoLayer) => {
        return infoLayer.layerid !== layerid;
      });
      // get layers with pin
      var pinLayers = _infoLayers.filter((infoLayer) => {
        return infoLayer.pin;
      });
      // remove pin on last layer with pin
      if (pinLayers.length === 0) {
        document.querySelector("#mv_marker")?.style.setProperty("display", "none");
      }

      // A layer can be visible in the legend without having generated an info tab.
      if (!tab) {
        return;
      }

      var panel = tab.closest(".popup-content").parentElement;
      var tabs = tab.parentElement.querySelectorAll("li");
      var info = document.querySelector(tab.querySelector("a").getAttribute("href"));

      if (tabs.length === 1) {
        tab.remove();
        info.remove();
        if (panel.classList.contains("active")) {
          panel.classList.toggle("active");
        }
        document.querySelector("#mv_marker")?.style.setProperty("display", "none");
      } else {
        if (tab.classList.contains("active")) {
          //Activation de l'item suivant
          var _next_tab = tab.nextElementSibling;
          _next_tab.querySelector("a")?.click();
          tab.remove();
          info.remove();
        } else {
          tab.remove();
          info.remove();
        }
      }
    },

    alert: function (msg, cls, ms) {
      (_message(msg, cls), ms);
    },

    toast: function (title, msg, cls, delay) {
      _messageToast(title, msg, delay, cls);
    },

    legendSize: function (img) {
      if (img.naturalWidth > 500) {
        //$(img).addClass("big-legend");
        img.closest("div")?.classList.add("big-legend");
        img.parentElement?.insertAdjacentHTML(
          "beforeend",
          '<span onclick="mviewer.popupPhoto(' +
            "this.parentElement.getElementsByTagName('img')[0].src)\" " +
            'class="text-big-legend"><span><i class="ri-expand-diagonal-line"></i>' +
            "Agrandir la légende</span></span>"
        );
      }
    },

    toggleAllThemeLayers: function (e) {
      e.preventDefault;
      var themeid = e.currentTarget
        .closest("li")
        .getAttribute("id")
        .split("theme-layers-")[1];
      var theme = _themes[themeid];
      var status = _getThemeStatus(themeid);
      var visibility = false;
      if (status.status !== "full") {
        visibility = true;
      }
      if (visibility) {
        if (theme.groups) {
          Object.values(theme.groups).forEach(function (group) {
            Object.values(group.layers).forEach(function (layer) {
              if (!layer.layer.getVisible()) {
                mviewer.addLayer(layer);
              }
            });
          });
        } else {
          Object.values(theme.layers).forEach(function (layer) {
            if (!layer.layer.getVisible()) {
              mviewer.addLayer(layer);
            }
          });
        }
      } else {
        if (theme.groups) {
          Object.values(theme.groups).forEach(function (group) {
            for (const [key, layer] of Object.entries(group.layers)) {
              if (layer.layer.getVisible()) {
                mviewer.removeLayer(
                  document.querySelector(".mv-layer-details[data-layerid='" + key + "']")
                );
              }
            }
          });
        } else {
          for (const [key, layer] of Object.entries(theme.layers)) {
            if (layer.layer.getVisible()) {
              mviewer.removeLayer(
                document.querySelector(".mv-layer-details[data-layerid='" + key + "']")
              );
            }
          }
        }
      }
      _setThemeStatus(themeid);
      e.stopPropagation();
    },

    getLayers: function () {
      return _overLayers;
    },

    getLonLatZfromGeometry: _getLonLatZfromGeometry,

    ajaxURL: _ajaxURL,

    parseWMCResponse: _parseWMCResponse,

    deleteLayer: _deleteLayer,

    processLayer: _processLayer,

    initMap: _initMap,

    getLegendUrl: _getlegendurl,

    getProjection: function () {
      return _projection;
    },

    getSourceOverlay: function () {
      return _sourceOverlay;
    },

    setTopLayer: function (layer) {
      _topLayer = layer;
    },

    setInfoLayers: function (infoLayers) {
      _infoLayers = infoLayers;
    },

    createBaseLayer: _createBaseLayer,

    drawVectorLegend: _drawVectorLegend,

    overLayersReady: _overLayersReady,

    renderHTMLFromTemplate: _renderHTMLFromTemplate,

    initToolTip: _initTooltip,

    dispatchEvent: (name, detail) => {
      const event = new CustomEvent(name, { detail: detail });
      document.dispatchEvent(event);
    },
    events: function () {
      return _events;
    },
  }; // fin return
})();
