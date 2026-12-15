.. Authors :
.. mviewer team
.. Gwendall PETIT (Lab-STICC - CNRS UMR 6285 / DECIDE Team)

.. _configlayers:

Configurer - Les couches
########################


**Syntaxe** ``<layer>``
***************************

Élément enfant de ``<theme>`` ou ``<group>``

.. code-block:: xml
       :linenos:

	   <layer   
                id=""
                name=""
                scalemin=""
                scalemax=""
                visible=""
                owsoptions=""
                owslegendoptions=""
                tiled=""
                queryable=""
                fields=""
                aliases=""
                jsonfields=""
                type=""
                format=""
                filter=""
                filterstyle=""
                searchable=""
                searchid=""
                fusesearchkeys=""
                fusesearchresult=""
                useproxy=""
                secure=""
                authentification=""
                authorization=""
                toplayer=""
                exclusive=""
                infoformat=""
                infohighlight=""
                featurecount=""
                style=""
                styleurl=""
                styletitle=""
                stylesalias=""
                timefilter=""
                timeinterval=""
                timecontrol=""
                timevalues=""
                timemin=""
                timemax=""
                attributefilter=""
                attributefield=""
                attributevalues=""
                attributeoperator=""
                attributestylesync=""
                attributelabel=""
                attributefilterenabled=""
                opacity=""
                legendurl=""
                dynamiclegend=""
                vectorlegend=""
                nohighlight=""
                url=""
                attribution=""
                tooltip=""
                tooltipcontent=""
                tooltipenabled=""
                showintoc=""
                expanded=""
                metadata=""
                metadata-csw=""
                infopanel=""
                index=""
		minzoom=""
		maxzoom=""
                top=""
                defaultSensor=""
                selector=""
                datastreamsfilter=""
                multidatastreamsfilter="">
                <template url=""></template>
        </layer>

Paramètres obligatoires pour une configuration minimaliste
=================================================

* ``name`` :guilabel:`studio` : paramètre de type texte qui précise le nom de la couche.
* ``url`` :guilabel:`studio` : paramètre de type URL (URL du service web).
* ``id`` :guilabel:`studio` : paramètre de type texte qui renseigne l'identifiant technique de la couche côté serveur WMS ou WFS.


Paramètres pour gérer l'affichage de la couche
===================================================

* ``visible`` :guilabel:`studio` :  Booléen stipulant si la couche est visible par défaut.
* ``opacity`` :guilabel:`studio` : Opacité de la couche (1 par défaut).
* ``tiled`` :guilabel:`studio` : Booléen stipulant si on désire un affichage tuilé de la couche. Très utile pour affichage de grosses couches.
* ``xyz`` : Booléen optionnel. Si ``true`` sur une couche ``type="wms"``, mviewer charge l'URL comme un flux raster XYZ (`{z}/{x}/{y}`) au lieu d'émettre des requêtes WMS. Dans ce mode, les paramètres WMS et le GetFeatureInfo ne s'appliquent pas.
* ``style`` :guilabel:`studio` : Style(s) de la couche. Si plusieurs styles , utiliser la virgule comme séparateur. Si la couche est de type wms, il faut faire référence à un style sld. Si la couche est de type geojson, il faut faire référence à un style définit dans lib/featurestyles.js. Si la couche est de type vector-tms, le style correspond à la valeur indiquée en tant que première clé de la propriété "sources" du fichier de style au format JSON. Si la couche est de type customlayer, le style n'est pas défini ici.
* ``styleurl`` :guilabel:`studio` : pour les couches de type vector-tms uniquement, il indique l'URL vers le fichier de style au format JSON.
* ``styletitle`` :guilabel:`studio` : Titres à utiliser pour la liste des styles associés.
* ``stylesalias`` :guilabel:`studio` : Titres à utiliser pour chaques style. Utiliser la virgule comme séparateur si plusieurs styles.
* ``sld`` :guilabel:`studio` : URL d’un fichier SLD. Pour une couche WMS, cette URL doit être accessible au serveur WMS et la balise sld:Name contenue dans sld:NamedLayer doit être égale au nom de la couche sans mention du namespace, par exemple <sld:Name>aeroports</sld:Name>. Si plusieurs styles sont proposés, utiliser la virgule comme séparateur. Pour les couches vectorielles ``csv``, ``geojson``, ``kml`` et ``cluster``, le SLD est chargé par le navigateur et converti en style OpenLayers. Voir :ref:`configlayerscluster` pour les transformations PointStacker.
* ``index`` :guilabel:`studio` : Ordre d'affichage de la couche sur la carte et dans la légende au démarrage. Les couches avec ce paramètre seront visibles sous les toplayers. Les couches sans ce paramètre ni toplayer seront affichées dans l'ordre d'écriture dans le XML.
* ``scalemin`` :guilabel:`studio` : Échelle minimum de la couche.
* ``scalemax`` :guilabel:`studio` : Échelle maximum de la couche.
* ``dynamiclegend`` :guilabel:`studio` : Booléen précisant si la légende est liée à l'échelle de la carte et si elle nécessite d'être actualisée à chaque changement d'échelle de la carte.
* ``exclusive`` :guilabel:`studio` :  Booléen stipulant si la couche est exclusive. Si la valeur est "true", l'affichage de cette couche masquera automatiquement toutes les autres couches ayant ce paramètre activé.
* ``legendurl`` :guilabel:`studio` : Url permettant de récupérer la légende. Si non défini, c'est un GetLegendGraphic qui est effectué.
* ``servertype``: Permet d'indiquer le serveur de la couche (valeurs possibles : qgis|geoserver|ogc) pour la syntaxe du paramètre `filter`. `geoserver` par défaut.
* ``filter``: Expression pour ajouter un filtre WMS (CQL ou Qgis Filter ou OGC). Les expressions OGC Filter Encoding fonctionnent avec le servertype `ogc` (https://www.ogc.org/standards/filter/)

        * ``Avec GeoServer``: Par défaut si `servertype` absent, l'expression doit être du CQL. Ex: insee=35000 Ou INTERSECT(the_geom, POINT (-74.817265 40.5296504)) (http://docs.geoserver.org/stable/en/user/tutorials/cql/cql_tutorial.html#cql-tutorial)
        * ``Avec geOrchestra Gateway``: Les filtres CQL transmis dans l'URL doivent être encodés pour être correctement traités par la gateway Spring. Par exemple, ``CQL_FILTER=CODE_INSEE_DU_DEPARTEMENT='77'`` doit être transmis sous la forme ``CQL_FILTER=CODE_INSEE_DU_DEPARTEMENT%3D%2777%27``.
        * ``Avec Qgis Server``: L'expression doit être compatible Qgis Filter. Ex: countries:"name" = 'France' (http://docs.geoserver.org/stable/en/user/tutorials/cql/cql_tutorial.html#cql-tutorial)
        * ``Avec MapServer``: L'expression doit être compatible OGC Filter Encoding. Ex: <Filter><PropertyIsEqualTo><PropertyName>NAME</PropertyName><Literal>Halifax</Literal></PropertyIsEqualTo></Filter> (https://mapserver.org/ogc/filter_encoding.html#tests)

        * ``Echappement``: Dans tous les cas, l'expression devra être échapée  (https://www.w3.org/TR/xml/#syntax) !

* ``filterstyle`` :guilabel:`studio` : pour les couches de type vector-tms uniquement. Il permet de ne pas conserver, dans le style, la représentation de certaines couches. Cela permet donc de ne pas représenter un type de données présent dans le flux tuilé vectoriel. Il faut indiquer ici le nom d'une ou de plusieurs couches référencées dans la propriété "source-layer" du fichier de style au format JSON. Lorsque plusieurs couches sont à ajouter, le séparateur est la virgule et sans espace.
* ``toplayer`` :guilabel:`studio` : Booléan stipulant si la couche est affichée au premier plan sur la carte. La valeur par défaut est false. Si plusieurs couches sont en toplayer, elles seront affichées dans l’ordre d’écriture du XML.
* ``expanded`` :guilabel:`studio` : Booléan précisant si le panneau de la couche est agrandi au démarrage. La valeur par défaut est false.
* ``showintoc`` :guilabel:`studio` :  Booléen stipulant si la couche est affichée dans la légende. La valeur par défaut est true.
* ``minzoom`` :  pour les couches de type vector-tms, la valeur correspond au niveau de zoom minimal de visibilité de la couche. Par défaut, la valeur est récupérée à partir du fichier de style au format JSON. Pour plus de détail, voir la `documentation Openlayers <https://openlayers.org/en/latest/apidoc/module-ol_layer_VectorTile-VectorTileLayer.html>`_.
* ``maxzoom`` :  pour les couches de type vector-tms, la valeur correpond au niveau de zoom maximal de visibilité de la couche. Par défaut, la valeur est récupérée à partir du fichier de style au format JSON. Pour plus de détail, voir la `documentation Openlayers <https://openlayers.org/en/latest/apidoc/module-ol_layer_VectorTile-VectorTileLayer.html>`_.

Paramètres pour gérer attributions et métadonnées
=====================================================

* ``attribution`` :guilabel:`studio` : Copyright de la couche affiché sous la légende. Le mot-clé "metadata" permet de récupérer cette information depuis des métadonnées compliantes au Dublin Core (champs "source").
* ``metadata`` :guilabel:`studio` : Lien vers la fiche de metadonnées complète.
* ``metadata-csw`` :guilabel:`studio` : Requête CSW pour l'affiche dans la popup du détail de la couche. Mviewer récupère également la date de création ou dernière mise à jour si cela est en Dublin Core.

Paramètres pour gérer l'interrogation et la mise en forme de la fiche d'interrogation de la couche
===================================================================================================

* ``queryable`` :guilabel:`studio` : Booléen stipulant est ce que la couche est intérrogeable via un GetFeatureInfo.
* ``infoformat`` :guilabel:`studio` : Format du GetFeatureInfo. 2 formats sont supportés : text/html et application/vnd.ogc.gml. Le format application/vnd.ogc.gml est demandé pour l'utilisation de templates.
* ``infohighlight`` : Booléen précisant si les features de la couche sont mises en surbrillance en interrogeant leurs informations, défaut = true. Si false un markeur est affiché. Les styles utilisés pour la mise en surbrillance peuvent être configurés (voir ":ref:`configstyles`").
* ``featurecount`` :guilabel:`studio` : Nombre d'éléments maximun retournés lors de l'interrogation.
* ``fields`` :guilabel:`studio` :  Si les informations retournées par l'interrogation est au format GML, fields représente les attributs à parser pour générer la vignette.
* ``aliases`` :guilabel:`studio` : Si les informations retournées par l'interrogation est au format GML, aliases représente le renommage des champs parsés.
* ``jsonfields`` : Liste des champs de type json. Avec ce paramètre, mviewer parse le contenu des champs spécifiés en JSON, ce qui permet ensuite d'exploiter ces valeurs dans des boucles de templates mustache  pour afficher une liste, un tableau...

Paramètres pour gérer la recherche
======================================

* ``searchable``: Booléen précisant si la couche est interrogeable via la barre de recherche.
* ``searchengine``: Moteur de recherche utilisé entre elasticsearch et fuse. Défault=elasticsearch.
* ``searchid``: Nom du champ à utiliser côté WMS afin de faire le lien avec l'_id elasticsearch.
* ``iconsearch``: Lien vers l'image utilisée pour illustrer le résultat d'une recherche elasticsearch.
* ``fusesearchkeys``: Chaîne de caractères contenant la liste des champs de la couche à indexer pour la recherche. Les noms des champs doivent être séparés par des virgules. À n'utiliser que si searchengine = fuse.
* ``fusesearchresult``: Chaîne de caractères décrivant l'information à afficher dans les résultats de recherche. Cette chaîne contient soit le nom d'un champ de la couche soit un template Mustache combinant plusieurs noms de champs. Exemple : "{{name}} ({{city}})". A n'utiliser que si searchengine = fuse.

Paramètre pour le type de couche sensorthings
======================================

* ``url``: URI du service sensorthing.
* ``style``: Style à utiliser (sensorPolygon|sensorPoint) disponible dans le fichier ``js/featurestyles.js``.
* ``top``: Nombre d'observations à retourner. La limite est par défaut définie par les capacités du serveur publiant le service.
* ``defaultSensor``: Stream par défaut à afficher au clic. Valeur ``null`` par défaut.
* ``selector``: Query param ``select`` tel que ``Locations(33)/Things?$select=id,description`` pour filtrer les champs ``Things`` à retourner.
* ``datastreamsfilter``: Query param ``select`` tel que ``Datastreams($select=name,id)`` pour filtrer les champs ``Datastreams`` à retourner.
* ``multidatastreamsfilter``: Query param ``select`` tel que ``MultiDatastreams($select=name,id)`` pour filtrer les champs ``MultiDatastreams`` à retourner.

Plus d'informations sur le type de couche OGC SensorThings : 

.. Note::
        Documentation utile :
        `Spécifications OGC <https://www.ogc.org/standards/sensorthings>`_
        `Schéma SensorThings API <https://developers.sensorup.com/docs/#sensorthingsAPISensing>`_




Paramètres pour les couches non WMS
=======================================

* ``type``: Type de la couche (wms|geojson|kml|vector-tms|sensorthings|customlayer|import|csv|cluster) default=wms.
    * ``wms`` : couche WMS classique (OGC).
    * ``geojson`` : couche vectorielle au format GeoJSON.
    * ``kml`` : couche vectorielle au format KML.
    * ``vector-tms`` : couche vectorielle au format tuilé vectoriel (VectorTile) avec un style au format JSON.
    * ``csv`` : couche vectorielle au format CSV. L'encodage par défaut est UTF-8 et peut être modifié avec l'attribut ``encoding``. Certains CSV peuvent utiliser une authentification (e.g grist et le mode secure="apikey" à utiliser de préférence avec un proxy !)
    * ``cluster`` : couche vectorielle regroupant les points proches à partir de données CSV ou GeoJSON. Le regroupement est réalisé dans le navigateur, sans serveur WMS. Voir :ref:`configlayerscluster`. Pour un WMS, utiliser le SLD ou l'URL selon le type de serveur (e.g outil PointStacker du service WPS GeoServer). Il est possible que seul GeoServer propose cette capacité.
    * ``sensorthings`` : couche de type OGC SensorThings.
    * ``customlayer`` : couche vectorielle personnalisée. Si customlayer est défini, il faut instancier un Layer OpenLayers dans un fichier javascript ayant pour nom l'id de la couche (voir ":ref:`configfuse`"). Ce fichier js doit être placé dans le répertoire customlayers/.
    * ``import`` : couche vectorielle importée par l'utilisateur. Le format de la couche importée peut être GeoJSON, KML ou GPX. Le style de la couche importée est défini dans le fichier featurestyles.js. L’extension fileimport doit être obligatoirement activée.
* ``format`` : Pour une couche ``cluster``, permet de forcer le format de la source : ``csv``, ``geojson`` ou ``json`` (alias de ``geojson``). Sans cet attribut, une URL dont le chemin se termine par ``.csv`` utilise le chargeur CSV ; les autres URL utilisent le chargeur GeoJSON. Les paramètres de requête et le fragment de l’URL ne participent pas à cette détection. Les données JSON doivent respecter le format GeoJSON.
* ``delimiter`` : Séparateur des colonnes pour les couches de type ``csv`` et ``cluster`` utilisant une source CSV. Exemple : ``delimiter=";"`` pour un point-virgule ou ``delimiter=","`` pour une virgule. Si cet attribut est absent ou vide, le séparateur est détecté automatiquement. Pour une tabulation, utiliser ``delimiter="&#9;"`` dans le XML.
* ``encoding`` : Encodage du fichier pour les couches de type ``csv`` et ``cluster`` utilisant une source CSV. Si cet attribut est absent ou vide, le fichier est lu avec ``response.text()``, qui décode toujours en UTF-8, indépendamment de l'encodage du système et du charset indiqué dans l'en-tête HTTP ``Content-Type``. Si cet attribut est renseigné, utiliser un encodage reconnu par ``TextDecoder``, par exemple ``utf8``, ``windows-1252`` ou ``iso-8859-1``. Exemple : ``<layer type="csv" encoding="windows-1252" ...></layer>``.
* ``tooltip``: Pour les couches de type vecteur uniquement. Booléen précisant si les entités de la couche sont affichées sous forme d'infobulle au survol de la souris. (Les infobulles ne fonctionnent qu'avec une seule couche à la fois). Valeur par défaut = false.
* ``tooltipenabled``: Précise la couche prioritaire pour l'affichage des infobulles.
* ``tooltipcontent``: Chaîne de caractères décrivant l'information à afficher dans les infobulles. Cette chaîne contient soit le nom d'un champ de la couche soit un template Mustache (code html) combinant plusieurs noms de champs. Exemple : ``tooltipcontent="{{name}} - ({{city}})"``.

.. Note::
	Il est possible d'utiliser du code **HTML** pour mettre en forme la tooltip.
	Exemple : ``{{name}} </br> {{city}}``.
	En HTML, ``</br>`` permet d'effectuer un saut de ligne, ce qui nous permet ici d'avoir une tooltip sur 2 lignes. **Attention**, cette expression doit être convertie en une expression compatible XML, c'est à dire avec le code HTML échappé.
	Il existe des `outils en ligne <https://www.freeformatter.com/xml-escape.html>`_ pour cela.
	L'expression valide pour l'expression précédente est :
	``tooltipcontent="{name}} &lt;/br&gt; {{city}}"``

* ``vectorlegend`` : Booléen précisant si la légende pour les couches de type vecteur (customlayer ou import) est dynamiquement créée.
* ``nohighlight`` : Booléen précisant, pour les couches de type vecteur (customlayer, geojson ou import), si la mise en surbrillance du hover est désactivée.

Paramètres pour gérer la dimension temporelle des couches WMS
================================================================

* ``timefilter``: Booléen précisant si la dimension temporelle est activée pour cette couche. Voir (http://docs.geoserver.org/latest/en/user/services/wms/time.html)
* ``timeinterval``: Intervalle de temps day|month|year.
* ``timecontrol``: Type d'affichage de l'intervalle de temps calendar|slider|slider-range. Attention, le calendrier fonctionne correctement seulement avec des valeurs continues et régulières gérées par la données source.
* ``timevalues``: Valeurs temporelles séparées par des virgules. À utiliser avec le controle slider pour des valeurs non régulières ex (1950, 1976, 1980, 2004).
* ``timemin``: Date mini format : "yyyy-mm-dd".
* ``timemax``: Date maxi format : "yyyy-mm-dd".
* ``timeshowavailable``: Booléen pour n'afficher dans le calendrier que les dates disponibles fournies par le getCapabilities (à utiliser avec le type `calendar` uniquement)

Paramètres pour gérer le filtre attributaire (liste déroulante) des couches WMS
===================================================================================

* ``attributefilter`` :guilabel:`studio` :  Booléen précisant si on active la sélection attributaire par menu déroulant.
* ``attributefield`` :guilabel:`studio` : Nom du champ à utiliser avec le contrôle attributefilter.
* ``attributevalues`` :guilabel:`studio` : Valeurs de la sélection attributaire séparées par des virgules.
* ``attributealias``:  Noms affichsé dans la carte pour chaque valeur attributaire séparées par des virgules. [optionnel]
* ``attributelabel``:  Titre donnée à la liste des filtres.
* ``attributestylesync``: Booléen qui précise s'il convient d'appliquer un style (sld) spécifique lors du filtre attributaire. Dans ce cas la convention est la suivante : nom_style@attributevalue ou url_style_externe@attributevalue.sld.
* ``attributefilterenabled``: Booléen précisant si le filtre est activé par défaut (avec la première valeur de la liste attributevalues). Si cette option n'est pas activée, une valeur "Par défaut" apparaît dans la liste et ne filtre pas les données. Valeur par défaut = false.
* ``attributeoperator`` : Opérateur utilisé pour construire le filtre OGC (XML) : ``=``, ``like``, ``<``, ``>``, ``<=``, ``>=``, ``!=``. Defaut = ``=``. Par défaut, la comparaison est insensible à la casse.
* ``wildcardpattern`` : Pattern à utiliser pour les filtres utilisant l'opérateur ``like``. Defaut = ``%value%``. Autres possibilités : ``%value`` et ``value%``.

Si vous souhaitez effectuer un filtre sur plusieurs couches, voir :ref:`configcustomcontrol`

Autres paramètres
====================
* ``customlayer`` : Texte précisant le nom du fichier JavaScript permettant la création d'une couche ou bien l'url complète du fichier JavaScript.

        * ``URL renseignée``: le fichier JavaScript (.js) correspondant à l'URL est chargé
        * ``Nom du fichier renseigné``: l'URL est fabriquée automatiquement à partir de l'ID de la couche. Le fichier devra être dans le répertoire customLayers/layerid.js (ou layerid correspond à l'id de la couche)

* ``customcontrol`` : Booléen précisant si la couche dispose d'un addon html à intégrer. La valeur par défaut est false.

        * ``Valeur renseignée``: le fichier JavaScript (.js) correspondant à l'url est chargé
        * ``Valeur non renseignée``: l'url est fabriquée à partir de l'ID de la couche (ex: custom:ayers/layerid.js)

* ``customcontrolpath`` : Texte Précisant le répertoire hébergeant les fichiers nécessaires au contrôle. Dans ce pépertoire, il faut déposer un fichier js et un fichier html ayant pour nom l'id de la couche. La structure du js doit être la suivante : (../controls/epci.js). Valeur par défaut = customcontrols.
* ``secure`` :guilabel:`studio` : Texte précisant le niveau de protection de la couche Les valeurs possibles sont :
    * ``public`` : (ou paramètre absent), l'accès à la couche est public
    * ``global`` : l'accès à la couche est contrainte par le CAS geoserver. Un test est effectué pour savoir si la couche est accessible. Si ce n'est pas le cas, la couche est retirée du panneau et de la carte.
    * ``layer`` : l'accès à la couche nécessite une authentification sur le service (WMS). Un bouton "cadenas" est ajouté dans la légende pour cette couche. Au clic sur ce bouton, un formulaire est affiché permettant de saisir des identifiants d'accès qui seront envoyés à chaque appel au service.
    * ``apikey`` : l'accès à la couche nécessite une authentification via une clé API. Un bouton "cadenas" est ajouté dans la légende pour cette couche. Au clic sur ce bouton, un formulaire est affiché permettant de saisir la clé API qui sera envoyée à chaque appel au service.

* ``authorization`` : Permet d'indiquer des identifiants par défaut si secure est à "layer"
* ``useproxy`` :guilabel:`studio` : Booléen précisant s'il faut passer par le proxy ajax (nécessaire pour fixer les erreurs de crossOrigin lorsque CORS n'est pas activé sur le serveur distant.
* ``owsoptions`` : Pour une couche WMS, permet de forcer certains paramètres des requêtes GetMap. Exemple : "VERSION:1.1.1,EXCEPTIONS:application/vnd.ogc.se_inimage".
* ``owslegendoptions`` : Pour une couche WMS, Permet de personnaliser certains paramètres des requêtes GetLegend. En lien avec l'option `servertype`. Exemple Qgis serveur : "LAYERTITLE:false,ITEMFONTSIZE:15". Exemple GEOSERVER : en combinaison avec l'option `dynamiclegend`, il est possible de n'afficher que les éléments de la légende qui sont représentés sur la carte. L'option est : `owslegendoptions="hideEmptyRules:true"`.
* ``infopanel`` : Permet d'indiquer quel panel d'interrogation utiliser parmis top-panel ou bottom-panel ou modal-panel. Exemple: `infopanel="bottom-panel"`.

.. _configlayerscluster:

Regrouper des points avec une couche cluster
=======================================================

Source WMS
----------

L'afficahge en cluster est géré par le serveur cartographique.

- GeoServer

Pour GeoServer, vous pouvez utiliser l'outil PointStacker du service WPS pour générer un SLD de regroupement de points :
https://docs.geoserver.org/main/en/user/styling/ysld/reference/transforms/#point-stacker

Cette syntaxe est une extension du SLD via le service WPS est sort du standard OGC SLD.

.. note::

    Les WMS GeoServer ne doivent pas être tuilés pour fonctionner (utiliser `tiled="true"`).

- MapServer

Non compatible. 

MapServer utilise un mapfile pour réaliser des regroupements de points et n'est pas compatible avec notre système basé sur le SLD.

Voir : https://mapserver.org/mapfile/cluster.html

- Qgis Server

Non compatible.

Il n'existe pas de transformation SLD standard permettant de demander à QGIS Server de créer un QgsPointClusterRenderer. Le moteur de regroupement natif existe, mais n'est pas exposé par ce mécanisme SLD.

Une extension QGIS Server permettrai de supporter le regroupement de points via SLD (`vec:PointStacker` vers `QgsPointClusterRenderer`). Mais cette extension n'existe actuellement pas.

Sources vectorielles
--------------------

Le type ``cluster`` conserve les points dans une source vectorielle et les regroupe selon leur proximité à l’écran.
Il accepte un CSV contenant des coordonnées ou une source GeoJSON.
Un fichier SLD est optionnel : sans style personnalisé, les groupes sont représentés par un cercle de rayon 10 pixels affichant leur effectif, avec une distance de regroupement de 20 pixels.

Source CSV
----------

.. code-block:: xml

    <layer id="points_csv"
           name="Points regroupés depuis un CSV"
           type="cluster"
           format="csv"
           delimiter=";"
           url="data/points.csv"
           xfield="longitude"
           yfield="latitude"
           srs="EPSG:4326"
           queryable="true"
           visible="true"/>

Les attributs ``xfield`` et ``yfield`` désignent les colonnes de coordonnées (``longitude`` et ``latitude`` par défaut).
L’attribut ``delimiter=";"`` indique que les colonnes du CSV sont séparées par un point-virgule. Omettre cet attribut pour détecter automatiquement le séparateur.
L’attribut ``srs`` indique leur projection, par défaut ``EPSG:4326``.
Pour des coordonnées Lambert-93, utiliser ``srs="EPSG:2154"`` et renseigner ``xfield`` et ``yfield`` avec les noms des colonnes X et Y.
Les points sont reprojetés vers la projection de la carte avant le regroupement.
Les paramètres CSV existants, notamment ``encoding`` et ``geojsonField`` pour une géométrie GeoJSON ou WKT, restent utilisables.
Pour une URL sans extension, par exemple un export de service, indiquer explicitement ``format="csv"``.

Source GeoJSON et style PointStacker
-----------------------------------

.. code-block:: xml

    <layer id="points_json"
           name="Points regroupés depuis un GeoJSON"
           type="cluster"
           format="geojson"
           url="data/points.geojson"
           sld="demo/sld/cluster.sld"
           queryable="true"
           visible="true"/>

Le même attribut ``sld`` peut être ajouté à l’exemple CSV.
Pour une source GeoJSON dont les coordonnées sont en Lambert-93, ajouter ``srs="EPSG:2154"`` à la couche car sans cet attribut, la projection par défaut est ``EPSG:4326``.

Le chargeur va alors reprojetter les géométries GeoJSON vers la projection de la carte avant leur regroupement.

Vous trouverez un exemple transformation ``vec:PointStacker`` dans le fichier ``demo/sld/cluster.sld`` :

* ``cellSize`` définit la distance de regroupement en pixels ;
* ``count`` contient le nombre de points du groupe ;
* la taille ``8 * sqrt(count)`` définit le diamètre du cercle, converti en rayon pour OpenLayers ;
* le filtre ``count > 1`` réserve l’affichage de l’effectif aux groupes de plusieurs points.

Les expressions de taille prises en charge sont les constantes numériques, ``count``, la multiplication et ``sqrt``.

L'ensemble du fichier est compatible standard ``sld`` et doit donc être un SLD XML. Le chargement direct d’un fichier YSLD n’est donc pas pris en charge.

A noter que l'alias ``gs:PointStacker`` est également reconnu.

Pour le type de couche, vous pouvez utiliser le ``type="csv"`` ou ``type="geojson"`` associée à un SLD PointStacker pour obtenir un regroupement de points (cluster).

.. note::

    OpenLayers regroupe les points selon une distance, tandis que PointStacker utilise une grille côté serveur.
    Les groupes obtenus peuvent donc différer de ceux produits par GeoServer avec la même valeur de ``cellSize``.

Étiquettes et limites d’échelle
------------------------------

Pour un cluster contenant un seul point, les attributs de l’entité source restent disponibles dans les filtres et les étiquettes du SLD.
Pour un groupe de plusieurs points, utiliser la propriété ``count`` ; les attributs individuels ne sont pas agrégés.
La propriété ``count`` est réservée au regroupement et vaut ``1`` pour un point isolé, même si la source contient déjà un attribut de ce nom.

Par exemple, ajouter la règle suivante dans le ``FeatureTypeStyle`` pour afficher le champ ``nom`` des points isolés uniquement aux échelles inférieures à 1:50 000.
Remplacer ``nom`` par le champ à afficher dans votre source.

.. code-block:: xml

    <Rule>
        <Name>noms_points_isoles</Name>
        <ogc:Filter>
            <ogc:PropertyIsEqualTo>
                <ogc:PropertyName>count</ogc:PropertyName>
                <ogc:Literal>1</ogc:Literal>
            </ogc:PropertyIsEqualTo>
        </ogc:Filter>
        <MaxScaleDenominator>50000</MaxScaleDenominator>
        <TextSymbolizer>
            <Label>
                <ogc:PropertyName>nom</ogc:PropertyName>
            </Label>
            <Font>
                <CssParameter name="font-family">Arial</CssParameter>
                <CssParameter name="font-size">12</CssParameter>
            </Font>
            <Fill>
                <CssParameter name="fill">#333333</CssParameter>
            </Fill>
        </TextSymbolizer>
    </Rule>

Pour afficher les effectifs des groupes, utiliser une autre règle avec le filtre ``count > 1`` et une étiquette portant sur ``count``, comme dans ``demo/sld/cluster.sld``.

Les limites ``MinScaleDenominator`` (incluse) et ``MaxScaleDenominator`` (exclue) des règles de texte sont évaluées selon la résolution et les unités de la projection de la carte.
Les symboles peuvent ainsi rester visibles lorsque les étiquettes sont masquées, en les plaçant dans une règle distincte avec ses propres limites d’échelle.
Ce traitement des étiquettes s’applique aussi aux couches ``csv``, ``geojson`` et ``kml`` utilisant un SLD.

Légende du style SLD
-------------------

Pour les couches ``csv``, ``geojson``, ``kml`` et ``cluster`` utilisant un SLD, la légende est générée à partir de ses règles graphiques : lignes, surfaces et marques ponctuelles.
Chaque ligne de légende affiche le symbole et le nom de la règle issu de la lecture du SLD.
Les règles contenant uniquement du texte ne créent pas de ligne de légende.
La légende présente les règles graphiques sans appliquer leurs filtres ni leurs limites d’échelle.

Les cercles de rayon constant sont réduits si nécessaire avec un facteur commun pour tenir dans la légende tout en conservant leurs proportions.
Les tailles calculées à partir d’expressions, comme ``8 * sqrt(count)``, sont représentées par un symbole de taille fixe : la légende ne calcule pas un effectif représentatif.

Interroger un cluster
--------------------

Avec ``queryable="true"``, un clic sur un cluster interroge toutes les entités qu’il contient dans ``feature.get("features")`` :

- un groupe de plusieurs points produit plusieurs fiches d’information (le compteur indique logiquement le nombre d’entités du groupe)
- un cluster contenant un seul point produit une seule fiche

L'interrogation va donc fonctionner comme avec les autres types de couches.

Utiliser l'interrogation
=======================

Un contrôle, un résultat de recherche ou un autre script peut déclencher le même traitement sans simuler un clic sur la carte :

.. code-block:: javascript

    await info.queryFeatures(clusterFeature, "points_csv");

Voir :ref:`featureclick` pour les paramètres et les exemples d’utilisation de cette API.
Pour les custom layers et custom controls, ils disposent d’un gestionnaire ``handle`` continuent à recevoir le cluster d’origine pour conserver leur traitement personnalisé.

Zoom sur le paramétrage d'une couche provenant de Grist
=======================================================

Une couche Grist est exposée sous forme de CSV. Si le document n'est pas public, la couche doit utiliser ``secure="apikey"``.
Le cadenas affiché dans la légende ouvre un formulaire de saisie de la clé API. La clé est ensuite conservée dans le stockage de session du navigateur et les requêtes CSV utilisent l'en-tête ``Authorization: Bearer <clé-api>``.

De l'autre côté, le serveur qui héberge Grist doit autoriser les requêtes CORS provenant de l'application.
Si ce n'est pas le cas, vous pouvez utiliser un proxy (e.g Nginx).

L'exemple ci-dessous utilise un proxy inverse Nginx servi sous le chemin ``/grist/``.
Le paramètre ``useproxy="true"`` redirige l'URL Grist vers le proxy défini via ``<proxy>``.
L'attribut ``url`` de la couche reste l'URL Grist d'origine.

.. code-block:: xml

       <proxy url="https://mon-proxy.exemple/grist/"/>

.. code-block:: xml
       :linenos:

       <layer type="csv" id="csvType" name="Couche Grist"
           encoding="utf8"
           visible="true"
           queryable="true"
           useproxy="true"
           secure="apikey"
           xfield="LONGITUDE"
           yfield="LATITUDE"
           srs="EPSG:4326"
           tooltipcontent="{{CODE_FINESS}}"
           url="https://grist.numerique.gouv.fr/o/docs/api/docs/<id_doc>/download/csv?viewSection=4&amp;tableId=<id_table>"
           tooltip="true"
           searchable="true"
           searchengine="fuse"
           fusesearchkeys="nom,adresse"
           fusesearchresult="{{CODE_FINESS}}">
       </layer>

Avec cette configuration, la requête suivante :

.. code-block:: text

       https://grist.numerique.gouv.fr/o/docs/api/docs/<id_doc>/download/csv?tableId=<id_table>

est appelée par le navigateur via :

.. code-block:: text

       https://mywebsite/grist/o/docs/api/docs/<id_doc>/download/csv?viewSection=4&tableId=<id_table>

Le proxy doit transmettre l'en-tête d'autorisation à Grist. Voici un exemple minimal de configuration Nginx :

.. code-block:: nginx

       location /grist/ {
           proxy_pass https://grist.numerique.gouv.fr/;
           proxy_ssl_server_name on;
           proxy_set_header Host grist.numerique.gouv.fr;
           proxy_set_header Authorization $http_authorization;
       }

Si mviewer et le proxy sont sur des origines différentes, le proxy doit aussi retourner les en-têtes CORS appropriés, notamment :

* ``Access-Control-Allow-Origin``
* ``Access-Control-Allow-Headers`` (incluant ``Authorization``).

Pour un usage local, l'origine doit correspondre exactement à celle de mviewer (par exemple ``http://localhost:5051``).
Vous pouvez aussi utiliser ``*`` pour autoriser toutes les origines, mais cette syntaxe n'est pas recommandé pour un usage en production.

Zoom sur le paramétrage de gestion de l'ordre d'affichage des couches
=====================================================================

.. code-block:: xml
       :linenos:

	   <layer   index="1" showintoc="true" toplayer="true"/>

Par défaut, les couches sont affichées sur la carte par ordre d'appararition dans le fichier de configuration XML.
L'utilisateur a la possibilité d'utiliser les paramètres suivants pour forcer l'affichage au démarrage de l'application :

* ``toplayer`` :guilabel:`studio` : Ce paramètre va forcer l'affichage de la couche au dessus des autres couches.

Si une couche a un toplayer et un index de renseigné, l'index est ignoré.

Si plusieurs toplayers sont renseignés dans le fichier de configuration, l'ordre d'affichage est inversé par rapport à l'ordre d'apparition dans le XML. Ce fonctionnement correspond à une logique d'empilement.
La première couche est ajouté sur la carte, la seconde ensuite par dessus et ainsi de suite...

* ``index`` :guilabel:`studio` : L'objectif de ce paramètre est donc d'afficher la légende de façon identique à l'affichage sur la carte à l'initialisation de la carte.

Ce paramètre va permettre de forcer l'affichage de la couche à une position pour un index souhaité.
Ce paramètre `index` correspond sur la carte au paramètre [zIndex](https://openlayers.org/en/latest/apidoc/module-ol_layer_Layer-Layer.html) d'une couche OpenLayers.
Une couche avec le paramètre `index="2"` va donc afficher cette couche en seconde position (zIndex 2) et en seconde position dans la légende (sauf cas spécifique).

Par défaut, les couches avec un index seront toujours au-dessus des couches sans index.
Si deux couches ont le même index dans un même fichier de configuration XML, parmis ces deux couches, la couche en seconde position dans l'ordre d'apparition du fichier de configuration XML sera considérée sans index (voir explications suivantes).

.. code-block:: xml
       :linenos:

	   <layer   index="1" />
           <layer   index="2" />

* ``showintoc`` :guilabel:`studio`

Ce paramètre est fonctionnel avec les paramètres index ou toplayer car il ne gère pas l'ordre sur la carte. Il impactera l'affichage de la couche dans TOC ou dans la légende car la couche ne sera affichée que sur la carte et nulle part ailleurs. 

.. code-block:: xml
       :linenos:

	   <layer   index="1" />
           <layer   index="2" showintoc="true"/>
           <layer   toplayer="true" showintoc="true"/>
           <layer   index="4" />

* couches sans index, sans toplayer, sans showintoc


.. code-block:: xml
       :linenos:

	   <layer   index="1" />
           <layer   index="2" />
           <layer />
           <layer />

Pour le cas primaire où aucun paramètre n'est renseigné, c'est l'ordre d'apparition dans le fichier de configuration XML qui permet de définir l'ordre d'affichage des couches au démarrage.
Dans le cas où une configuration XML comprend des couches avec le paramètre `index` ou `toplayer` et des couches sans aucun de ces paramètres, alors les couches sans paramètre respectent ce principe.

On retrouvera donc en premier les toplayer, ensuite les couches avec index et enfin les couches sans index.
Pour rappel, les couches avec un index en doublon et placée en seconde position dans le XML sont considérée sans index et sont concernées par ce mécanisme d'affichage. Elles s'afficheront donc selon les autres couches sans paramètres dans l'ordre d'apparition dans XML.


**Syntaxe** ``<template>``
******************************

Elément enfant de ``<layer>``

Cet élément optionnel, permet d'associer un template type Mustache (https://github.com/janl/mustache.js) à la fiche d'information de la couche.
 Pour fonctionner, il faut que le paramètre  ``infoformat`` ait la valeur "application/vnd.ogc.gml".
 Le template peut être un fichier statique ex templates/template1.mst ou directement saisi dans le noeud <template> avec les balises <![CDATA[ ]]>.

.. code-block:: xml
       :linenos:

	   <template   url="" />

**Paramètres**

* ``url`` :guilabel:`studio` : paramètre obligatoire de type url qui indique l'emplacement du template à utiliser.
