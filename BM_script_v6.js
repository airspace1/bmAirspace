// LOCAL HOSTING
    // in terminal navigate to 
    // run: cd /Users/justinlott/Library/Mobile\ Documents/com~apple~CloudDocs/Other/Random\ Stuff/BM\ Airport\ Website/2022/Cesium-1.94.3/
    // run: npm start
    // for sandcastle navigate to: localhost:8080
    // navigate to: http://localhost:8080/Airspace_Files_88NV/BM_html_localhost.html

    // The URL on your server where CesiumJS's static files are hosted.
    //window.CESIUM_BASE_URL = '../Build/Cesium/';


//Notes
		//All cartographic positions made from Degrees are automatically converted and stored in Radians
	    //Variables
			//pos_ indicates a position variable (IE contains longitude, lattitude, height data)
			//hdg_ indicates a heading variable measured in degrees
			//dis_ indicates a distance variable
           	//All headings are in degrees. All distances are in meters
			//arrays with HPR means heading pitch roll (all in degrees). So heading = [0]Cesium has a built in orientation.heading/pitch/roll but it's annoyingly verbose so i shortened to HPR
			//arrays wity LLH means longitude latitude height (height is in meters). so lat = [1] Cesium has "Cesium.Cartographic.fromDegrees(longitude, latitude, height, result) " but that's verbose also 
			//paths with Alt are for the alternative pattern, which uses many but not all of the prevailing pattern points
	

Cesium.Ion.defaultAccessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiI5NTIyNzllYS1kMzg3LTQwNGQtOTgxZS1jMzkxMDI4MmI3NGQiLCJpZCI6MTE1NzUsInNjb3BlcyI6WyJhc3IiLCJnYyJdLCJpYXQiOjE1NTkyNjEzNTd9.thG0XxQQsM0uon1c9fFN4QqMFIW8F8XPkpARzEtlmdE';

function startup(Cesium) {
    "use strict";
	
//Sandcastle_Begin

// ------------------  Key Setup Variables --------------------- //

	console.log ("-----------start");
	
	var terrainExag = 1.0; //exaggerates the height of terrain by this multiple

	var viewer = new Cesium.Viewer('cesiumContainer', {
			terrainProviderViewModels : [], //Disable terrain changing
			terrainExaggeration : terrainExag,
			terrainProvider: Cesium.createWorldTerrain({
				requestVertexNormals: true //required for terrain shading	
			}),
			targetFrameRate : 60, //default is 60,  lowering it improves performance
			baseLayerPicker : false,
			imageryProvider : Cesium.createWorldImagery({
				style : Cesium.IonWorldImageryStyle.AERIAL_WITH_LABELS
			}),
    		infoBox : false, //Disable InfoBox widget
    		selectionIndicator : false //Disable selection indicator
		});

		//AssetId 3 = bing maps areal with lables. 
		const imageryLayer = viewer.imageryLayers.addImageryProvider(
			new Cesium.IonImageryProvider({ assetId: 3 })
		  );


	// Variables
	var canvas = viewer.canvas;
	var camera = viewer.camera;
	var scene = viewer.scene;
	var permanentEntities = viewer.entities.add(new Cesium.Entity()); //group for entities that are present for both patterns
	var pathEntities = viewer.entities.add(new Cesium.Entity());      //groups all Prevailing FLIGHT PATHS together for eash show/hide toggling
	var pathEntities_Alt = viewer.entities.add(new Cesium.Entity());  //groups all Alternative FLIGHT PATHS together for easy show/hide toggling
	var planeEntities = viewer.entities.add(new Cesium.Entity());     //groups all PLANES on Prevailing flight path for easy deletion when displaying alt pattern 
	var planeEntitiesAlt = viewer.entities.add(new Cesium.Entity());  //groups all PLANES on Alternative flight path for easy deletion when displaying alt pattern 
	var planeEntities_Alt = viewer.entities.add(new Cesium.Entity()); //groups all ground entities like runways, pentagon, road, etc 
	var debuggingEntities = viewer.entities.add(new Cesium.Entity()); ///for dubugging
	
	var altPatExists = "no"; //Has alternative pattern been built yet? It gets built when user changes pattern to Alternate for the first time
	var patternInUse = "prevailing"; //Choice is 'prevailing' or 'alternate'

	// Increase fog from default to increase performance
	scene.fog.enabled = true;
	scene.fog.density = 0.0003;
	scene.fog.screenSpaceErrorFactor = 4.0;
	scene.terrainProvider = Cesium.createWorldTerrain(); // need to disable this line for offline mode
	scene.globe.enableLighting = true; //Enable lighting based on sun/moon positions
	scene.globe.depthTestAgainstTerrain = true; //Enable depth testing so things behind the terrain disappear (improves performance).
	scene.logarithmicDepthBuffer = false; //there is a bug such that without this sometimes part of lines disappear. https://groups.google.com/forum/#!topic/cesium-dev/NZwZnQnmC2U
	
	Cesium.Math.setRandomNumberSeed(3); //Set the random number seed for consistent results.

	//Set bounds of our simulation time
    var totalSeconds = 0.5*60*60;  //0.5 hours in seconds
    var start = Cesium.JulianDate.fromDate(new Date(2017, 2, 25, 16));
    var stop = Cesium.JulianDate.addSeconds(start, totalSeconds, new Cesium.JulianDate());

	//Make sure viewer is at the desired time.
    viewer.clock.startTime = start.clone();
    viewer.clock.stopTime = stop.clone();
    viewer.clock.currentTime = start.clone();
    viewer.clock.clockRange = Cesium.ClockRange.LOOP_STOP; //Loop at the end
    viewer.clock.multiplier = 10; //speeds up time by a multiple
    viewer.timeline.zoomTo(start, stop); //Set timeline to simulation bounds
    
//#region --- Fixed Variables --	
	//---------------------------------------- Fixed Non-Location Variables -----------------------------------------
	//---------------------------------------------------------------------------------------------------------------

	console.log ("-------------fix non location vars");
	
	//Conversions
    var rKM = 6378.14;   // Radius of earth in km
	var mi2m = 1609.34;  // 1mi in meters
    var kt2m = 1852;     // 1kt in meters per hour
	var ft2m = 0.3048;   // 1ft in meters

    //Altitudes
    var playaElev = 3904*ft2m*terrainExag; 
    var runwayElev = playaElev+10;				//Runway elevation. Yes the runway is on the playa... but the play aelev varies. addtin 10m ensures that the runway isnt rendered slightly underground

    var	patternAltSL = 5000*ft2m;
    var	patternAltFA = 5500*ft2m;
    var scenicAltUL = playaElev +305;
    var scenicAltSL = 5500*ft2m;
    var scenicAltFA = 6000*ft2m;
    var scenicAltIB = 7000*ft2m;
	var dis_upwind = 1*mi2m;			//used for alt pattern (regular traffic pattern based on location of RR tracks not runway)
	var dis_crosswind = dis_upwind;		//used for alt pattern (regular traffic pattern based on location of RR tracks not runway)
    

	//Distances & Headings
    var dis_runwayLength = 6000*ft2m;				//in feet, then converted to meters
    var dis_runwayWidth = 100;						//in meters not to scale (would be too small to see)
    var hdg_runway = 240;						//Runway heading in degrees
	var hdg_playa = 230;							//Heading from event straigt down playa towards Gerlach
    var dis_patternWidth = 3000*ft2m;	            //distance from runway edge to pattern downwind
    var dis_railPattern = 1000*ft2m; 	        //feet away from rail for inbound GA and CH patterns
	var hdg_dis_ulRunway =[280,700];    			//Heading & dist from point 5 to UL N.E. corner
	
    //var baloonsHdgDist = [hdg_runway-45,5000*ft2m]; //hdg and Distance from end of landing runway to baloons. angle

    var planesInScenic = 15;
    var landingsPerHour = 30;
	
	//For Camera Tour
	var pause = 'pause';	// used to pause the airspace tour for a few seconds
    var hide = 'hide';		// used to hide the airplanes
    var show = 'show';		// used to show the airplanes
    var camPathPoint = 0;	// set the camera path point to 0 (ie at the start)
//#endregion	

//#region --- Functions	---
	//---------------------------------------------- Functions ---------------------------------------------|
	//------------------------------------------------------------------------------------------------------|



	console.log ("-----------functions");
	
	// Useful for debugging. Print current lon, lat, height, heading, pitch, roll to console
	var handler = new Cesium.ScreenSpaceEventHandler(canvas);
	handler.setInputAction(function() {
		var lon = Cesium.Math.toDegrees(camera.positionCartographic.longitude);
		var lat = Cesium.Math.toDegrees(camera.positionCartographic.latitude);
		var height = camera.positionCartographic.height;
		
		var pitch = Cesium.Math.toDegrees(camera.pitch);
		var roll = Cesium.Math.toDegrees(camera.roll);
		var heading = Cesium.Math.toDegrees(camera.heading);
		
		console.log(lon + ' lon, '+lat+' lat, '+ height +' height, '+heading +' hdg, ' +pitch +' pitch, '+roll + ' roll, ');
		console.log('Cesium.Cartographic.fromDegrees(' + lon + ',' + lat + ',' + Math.round(height) + ');');
		console.log('[' + Math.round(heading) + ',' + Math.round(pitch) + ',' + Math.round(roll) + ']');
	}, Cesium.ScreenSpaceEventType.RIGHT_DOWN);   

	function pos_shift(position,heading,distance,new_height) {
		// Function creates a new point using an existing point as the starting point. Assumes lon and lat are in degrees. new_height in meters
        //Cesium probably has built in functions for this

		//ADD: if new_height is not provided then set new_height to position.height
		
		var dKM = distance/1000;   // convert dist from meters to km

		// Convert degrees to Radians (Radians required for trig math below)
		var lat1R = position.latitude;
		var lon1R = position.longitude;
		var hdgR = Cesium.Math.toRadians(heading);
		
		var lat1D = Cesium.Math.toDegrees(lat1R);
		var lon1D = Cesium.Math.toDegrees(lon1R);
	
		//Calculate new position in Radians
		var lat2R = Math.asin(Math.sin(lat1R)*Math.cos(dKM/rKM) + Math.cos(lat1R)*Math.sin(dKM/rKM)*Math.cos(hdgR));
		var lon2R = lon1R + Math.atan2(Math.sin(hdgR)*Math.sin(dKM/rKM)*Math.cos(lat1R),Math.cos(dKM/rKM)-Math.sin(lat1R)*Math.sin(lat2R));

		var lat2D = Cesium.Math.toDegrees(lat2R);
		var lon2D = Cesium.Math.toDegrees(lon2R);
		
		// create position variable to return
		var tab = new Cesium.Cartographic.fromRadians(lon2R, lat2R, new_height);
		
		var lat2D = Cesium.Math.toDegrees(tab.latitude);
		var lon2D = Cesium.Math.toDegrees(tab.longitude);
		//console.log("pos shift new: lon: " + lon2D + " lat: " + lat2D + " height: " + tab.height);

		return tab;
	}

	function getHdg (point1, point2) {
		// Function returns the heading between two points (from point 1 to point 2). assumes points are in degrees
		
		//abbreviate points (in degrees)	
		var lon1 = point1.longitude;
		var lon2 = point2.longitude;
		var lat1 = point1.latitude;
		var lat2 = point2.latitude;
		  
		  
		var y = Math.sin(lon2 -lon1)*Math.cos(lat2);
		var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lon2 -lon1);
		var hdgRadians = Math.atan2(y,x);
		var hdgDegrees = Cesium.Math.toDegrees(hdgRadians);
		if (hdgDegrees<0) {hdgDegrees = hdgDegrees+360}
	
		return hdgDegrees;
	}

	function getDist (point1, point2) {
		//Function returns distance between two points in meters. 
		
		//"R" signifies units in Radians
		var lat1R = point1.latitude;
		var lat2R = point2.latitude;
		var diff_latR = point2.latitude - point1.latitude;
		var diff_lonR = point2.longitude - point1.longitude;
		
		var a = Math.sin(diff_latR/2) * Math.sin(diff_latR/2) +
				Math.cos(lat1R) * Math.cos(lat2R) *
				Math.sin(diff_lonR/2) * Math.sin(diff_lonR/2);
		var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
		var d = rKM * c * 1000;  //convert to meters
		return d;
	   }
   
	function getDistArray (array) {
		//Function takes an array of points and (treating it as a path)  measures the total distance along that path. Used to get total flight distance along a route
		
		//console.log("getDistArray: array len " + array.length);
		//console.log("getDistArray: array " + array);
		var tot_dis = 0;
		for (var i=0; i<array.length - 1; i++) {
			//console.log("getDistArray = i/array[i]/array[i+1] " + i+"/"+array[i] +"/" +array[i+1]);
			var leg_dis = getDist (array[i],array[i+1]);
			//console.log("getDistArray leg_dis " + leg_dis);
			tot_dis = tot_dis + leg_dis;
		}
		//console.log ("getDistArray dist: " + tot_dis);
		return tot_dis;
	}

	function flightPath(pointArray,speed,color,name, planesInPath, pathGroup, planeGroup) {
		//Function draws the flight paths, creates planes, and puts planes on the paths
		pointArray = roundCorners(pointArray);
		var pointArrayCartesian = Cesium.Ellipsoid.WGS84.cartographicArrayToCartesianArray(pointArray);
		speed = speed * kt2m;    //convert knots/hr to meters/hr
		var flightTime = getDistArray(pointArray)/speed*60*60;  //in seconds
	
		//console.log("flightTime : "+ flightTime);
		var numPlanes = totalSeconds/flightTime;    //Gets # of planes needed to loop for the duration of the timeline
		numPlanes = numPlanes * planesInPath;    //if we want 4 planes in the pattern at any one time, we need to multiply by 4
		
		//Draws flight Path
		var path = viewer.entities.add({
			parent : pathGroup,
			polyline : {
				positions : pointArrayCartesian,
				width : 5,
				material : new Cesium.PolylineGlowMaterialProperty({
					glowPower : 0.2,
					color : color
				})
			},
			wall : {
				positions : pointArrayCartesian,
				material : Cesium.Color.fromAlpha(color,0.13),
			}
		});
		//console.log("flight path drawn");
		//iterate through # of plane instances we want to create
		for (var x=0; x<numPlanes; x++){
			var time;
			var seconds=0;
			var position;
			var waypoints = new Cesium.SampledPositionProperty();
			
			var planeStart = Cesium.JulianDate.addSeconds(start, x * totalSeconds / numPlanes, new Cesium.JulianDate());  //sets the "start second" IE second in timeline for plane to start route
			var planeStop = Cesium.JulianDate.addSeconds(planeStart, flightTime, new Cesium.JulianDate());  //sets the "start second" IE second in timeline for plane to start route

			//iterate though waypoings: calc time and position for each waypoint and put into array of waypoints
			for (var i=0; i<pointArray.length; i++) {
				if (i === 0) {
					time = Cesium.JulianDate.addSeconds(planeStart, seconds, new Cesium.JulianDate());
					position = Cesium.Cartesian3.fromRadians(pointArray[i].longitude, pointArray[i].latitude, pointArray[i].height);
			  
				} else {
					var dist = getDist (pointArray[i-1],pointArray[i]);
					seconds = seconds + dist/speed*60*60;  //meters per hr converted to meters seconds
	 
					time = Cesium.JulianDate.addSeconds(planeStart, seconds, new Cesium.JulianDate());
					position = Cesium.Cartesian3.fromRadians(pointArray[i].longitude, pointArray[i].latitude, pointArray[i].height);
				}
				waypoints.addSample(time, position);
				//console.log(time +' '+position + ' '+ x+' '+i);
			}
			
			//Create the path and animate the airplane for the set of points caculated above
			
			//Actually create the plane entity
			viewer.entities.add({
				parent : planeGroup,
				name : name+(x+1),
				id : name+(x+1),
				//Set the entity availability to the same interval as the simulation time.
				availability : new Cesium.TimeIntervalCollection([new Cesium.TimeInterval({
					start : planeStart,
					stop : planeStop
				})]),
				position : waypoints,
				//Automatically compute orientation based on position movement.
				orientation : new Cesium.VelocityOrientationProperty(waypoints),
				model : {                              //Load the Cesium plane model to represent the entity
					uri : '../Apps/SampleData/models/CesiumAir/Cesium_Air.glb',
                    //uri : Cesium.IonResource.fromAssetId(1136076), //apparently a new way to pull from your ion profile but doesn't work in sandcastle. might need to be asynchronous
					//uri : '../SampleData/models/CesiumAir/Cesium_Air.glb',  //for sandcastle
					minimumPixelSize : 32
				}
		   });
		}
	   // Hide alternate pattern planes and paths on startup
			pathEntities_Alt.show = false;
			planeEntities_Alt.show = false;
	}

	function addLabel(lon, lat, label, height, Xoffset, Yoffset) {
		//Function adds labels to the map
		
		Sandcastle.declare(addLabel);
			viewer.entities.add({
				parent : permanentEntities,
				position : Cesium.Cartesian3.fromRadians(lon, lat, height),
				label : {
					text : label,
					font : '18px Arial',
					horizontalOrigin : Cesium.HorizontalOrigin.LEFT,
					verticalalOrigin : Cesium.HorizontalOrigin.BOTTOM,
					//scaleByDistance : new Cesium.NearFarScalar(25000, 1, 50000, 0.25),
					fillColor : Cesium.Color.WHITE,
					outlineColor : Cesium.Color.BLACK,
					outlineWidth : 2,
					style : Cesium.LabelStyle.FILL_AND_OUTLINE
				}
			});
	}

	function camFlyPath (posArray, hprArray, duration) {
		// Function flys the camera around
		
		var destination;
		var heading;
		var pitch;
		var roll;
		var origDuration = duration;
		var cameraPos;
	   
		console.log(" ");
		console.log("point" + camPathPoint); 
		 
		//fly from point to point, using callback "complete" to go to next point
		if (camPathPoint < posArray.length) {
			//set camera variables.
			cameraPos = camera.positionCartographic;
			switch(posArray[camPathPoint]) {
					
				case "pause": //set a longer duration and add some height so the camera isnt totally still
					destination = Cesium.Cartesian3.fromRadians(cameraPos.longitude, cameraPos.latitude, cameraPos.height+300);
					heading = camera.heading;
					pitch = camera.pitch;
					roll = 0;
					duration = 5;
					console.log('pause');
					break;
					
				default:
					destination = Cesium.Ellipsoid.WGS84.cartographicToCartesian(posArray[camPathPoint]); //convert positions to cartesian, whcih camera uses
					heading = Cesium.Math.toRadians(hprArray[camPathPoint][0]);
					pitch = Cesium.Math.toRadians(hprArray[camPathPoint][1]);
					roll = Cesium.Math.toRadians(hprArray[camPathPoint][2]);
					break;	
			}
			
			console.log("Destination: "+Cesium.Ellipsoid.WGS84.cartesianToCartographic(destination));		
			console.log("Heading: " +heading+" Pitch: " +pitch+" Roll: " + roll);
			
			//do the flying
			viewer.camera.flyTo({
				destination : destination,
				orientation : {
					heading : heading,
					pitch : pitch,
					roll : roll
				},
				duration : duration,
				easingFunction : Cesium.EasingFunction.SINUSOIDAL_IN_OUT,
				complete : function() {
					camPathPoint++;
					camFlyPath(posArray,hprArray,origDuration); 
				}
			});
		} else {
			camPathPoint = 0;
		}
	}

	function camFlyPathManual (posArray, hprArray, duration) {
		//Function is the manual version of camFlyPath for making the video and pauses at each point so i can narrate.
		//I click a button to continue to next point
		//camFlyPathManual also has a 'hide' case that camFlyPath does not, this is so i can show airspace without flight paths
		
		var destination;
		var heading;
		var pitch;
		var roll;
		var origDuration = duration;
		var cameraPos;
		
		console.log(" ");
		console.log("point" + camPathPoint);
	   
		//fly from point to point, no callback used. 
		if (camPathPoint < posArray.length) {
			
			//set camera variables
			cameraPos = camera.positionCartographic;
			switch(posArray[camPathPoint]) {
					
				case "pause":
					destination = Cesium.Cartesian3.fromRadians(cameraPos.longitude, cameraPos.latitude, cameraPos.height+300);
					heading = camera.heading;
					pitch = camera.pitch;
					roll = 0;
					duration = 6;
					console.log('pause');
					break;
					
				case "hide":
					destination = Cesium.Cartesian3.fromRadians(cameraPos.longitude, cameraPos.latitude, cameraPos.height);
					heading = camera.heading;
					pitch = camera.pitch;
					roll = 0;
					duration = 0.5;
					pathEntities.show = false;
					//planeEntities.show = false;
					pathEntities_Alt.show = false;
					//planeEntities_Alt.show = false;
					console.log("hidden");
					break;
					
				case "show":
					destination = Cesium.Cartesian3.fromRadians(cameraPos.longitude, cameraPos.latitude, cameraPos.height);
					heading = camera.heading;
					pitch = camera.pitch;
					roll = 0;
					duration = 0.5;
					console.log(patternInUse + " pattern is active");
					if (patternInUse === 'prevailing') {
						pathEntities.show = true;
						planeEntities.show = true;
					}
					if (patternInUse === 'alternate') {
						pathEntities_Alt.show = true;
						planeEntities_Alt.show = true;
					}
					console.log("shown again");
					break;
					
				default:
					destination = Cesium.Ellipsoid.WGS84.cartographicToCartesian(posArray[camPathPoint]); //convert positions to cartesian, whcih camera uses
					heading = Cesium.Math.toRadians(hprArray[camPathPoint][0]);
					pitch = Cesium.Math.toRadians(hprArray[camPathPoint][1]);
					roll = Cesium.Math.toRadians(hprArray[camPathPoint][2]);
					console.log('default');
					break;
			}
			//var destCart = Cesium.Cartographic.fromCartesian(destination);
			console.log("Destination: " + destination);
			console.log(heading +" hdg," + pitch + " pitch,");
			
			//do the flying
			viewer.camera.flyTo({
				destination : destination,
				orientation : {
					heading : heading,
					pitch : pitch,
					roll : roll
				},
				duration : duration,
				easingFunction : Cesium.EasingFunction.SINUSOIDAL_IN_OUT,
				complete : function() {
					camPathPoint++;
					//camFlyPath(posArray,hprArray,origDuration);
				   
				}
			});
		
		} else {
			camPathPoint = 0;
		}

	}

	function roundCorners (posArray){
		//This function takes position arrays (IE paths on the map) and rounds the sharp corners. Planes don't turn on a dime, so realistic
		//flight paths must have rounded turns. It does this by 1. chopping off the tip of the triangle, 2. finding the arc between the 
		//two legs and 3. picking a few points on that arc and inserting them into the position array. So you come out of this function
		//with a significantly larger number of points. each turn adds the amount points in the addPoints variable. the higher that
		//variable, the smoother the turn.	
		
		var arrayCounter = 0;
//		var addPoints = 5; // higher makes turns smoother, but inserts more points into the posArray
		var arcInterval = 20; //in degrees
		
		var heightChgTemp;
		var heightTemp;
		var posStart;
		var posVertex;
		var posEnd;
		var posStartChop;
		var posEndChop;
		var posMin;
		var hdg2Start; //heading from vertex (tip of turn triangle) IE Leg 1
		var hdg2End; //heading from vertex (tip of turn triangle) IE Leg 2
        var hdg2Center; //heading to center of circle
		var angleVertex;
		var posArrayReturn = [];

		for (arrayCounter=0; arrayCounter < posArray.length-2; arrayCounter++){
			//First find the angle of the turn. Essentially treats the turn as a triangle. Time to get our trig on!!!
			posStart =	posArray[arrayCounter];
			posVertex =	posArray[arrayCounter+1];
			posEnd =	posArray[arrayCounter+2];
			hdg2Start = getHdg(posVertex,posStart);
			hdg2End = getHdg(posVertex,posEnd);
			angleVertex = Math.abs(hdg2Start-hdg2End);
			if (angleVertex > 180) {
				angleVertex = 360 - angleVertex;
			}
			
			//Add the very first point in the posArray
			if (arrayCounter == 0) {
				posArrayReturn.push(posStart); 
			}

			//If the angle is less than 1 interval, then just skip, but add vertex to return array
			if (angleVertex > 180-arcInterval) {
				console.log ("skipped rounding");
				posArrayReturn.push(posVertex);
				continue;
			}
			var angleBase = (180-angleVertex)/2; // the non vertex angles in an isosceles triangle are equal (and the angles of all triangles add up to 180)
			var disChop = Math.pow((360-angleVertex),4)/20000000; // meters from vertex to chop off the tip of the turn triangle. inversely related to apex angle size. 

			//Now determine the chop points. this makes for an isosceles triangle. 
			//Remember, The path may be sloping so we need to figure out the correct interpolated height for these new points.
			//leg1
			var disLeg1 = getDist(posVertex, posStart); // leg length
			heightChgTemp = posVertex.height-posStart.height; //height change over leg, measured from vertex
			heightTemp = posVertex.height - heightChgTemp*(disChop/disLeg1); //interpolate height change from vertex to disChop and subtract from vertex height
			posStartChop = pos_shift(posVertex, hdg2Start, disChop, heightTemp); 
		
			//leg2
			var disLeg2 = getDist(posVertex, posEnd); // leg length
			heightChgTemp = posVertex.height-posEnd.height; //height change over leg, measured from vertex
			heightTemp = posVertex.height - heightChgTemp*(disChop/disLeg2); //interpolate height change from vertex to disChop and subtract from vertex height
			posEndChop = pos_shift(posVertex, hdg2End, disChop, heightTemp); 

			//Imagine a circle that is tangent to the posStartChomp and posEndChomp points.
			//need to find center of that circle, so we need the radius and the heading from a chomp point. 
			//the hdg to a radius is always perpendicular to a tangent. So in this case, perpendicular to the hdg2Start and hdg2End variables.
			var hdgMin = Math.min(hdg2Start,hdg2End); //Find the minimum heading so we are always adding to find the perpendicular heading towards center of circle (rather than away from it)
			var hdgMax = Math.max(hdg2Start,hdg2End); //Find the max heading so we are always adding to find the perpendicular heading towards center of circle (rather than away from it)
		
			//Need to figure out which of the legs that minimum heading corresponds to. 
			if (hdgMin == hdg2Start) {
				posMin = posStartChop;
				//console.log("leg 1 is min");
			} 
			if (hdgMin == hdg2End) {
				posMin = posEndChop;
				//console.log("leg 2 is min");
			}
		
			//Now find the perpendicular heading that points towards circle center (obviously there are two perpendicular directions)
			//perpendicular can be +90 or -90. which to use depends on angleVertex
			if((hdgMax-hdgMin) <= 180){
				hdg2Center = hdgMin+90;
			} else {
				hdg2Center = hdgMin-90;
			}
			
			if (hdg2Center>360) {
				hdg2Center = hdg2Center - 360;
			}
		
			//the angle between the disBase and the legs is the baseAngle.
			//but now imagine a triangle where the vertex is the center of the tangent circle. 
			//its base = disBase, but its base angle may be different. A tangent to a circle is always at a right angle (90)to the radius to the tangent
			//so the angle of the triangle from the circle center to the disBase is 90 = angleBase
			var disBase = getDist(posStartChop,posEndChop);
			var angleCircleBase = 90 - angleBase; 
			var radius = disBase/(2*Math.cos(Cesium.Math.toRadians(angleCircleBase))); //angleCircleBase is the mirrored angle in an isosceles triangle (IE not vertex) for the triangle with the circle center as its apex

			//Now we have all the elements to find the center of the circle whose arc will round the corner
			var posCircleCenter = pos_shift(posMin,hdg2Center,radius,posMin.height);
/*		
			//draw circle for debugging
			viewer.entities.add({
				parent : debuggingEntities,
				position : Cesium.Cartesian3.fromRadians(posCircleCenter.longitude, posCircleCenter.latitude),
				ellipse : {
					semiMinorAxis : radius,
					semiMajorAxis : radius,
					outline : true,
					outlineColor : Cesium.Color.YELLOW,
					outlineWidth : 10,
					material : Cesium.Color.fromAlpha(Cesium.Color.GREEN,0.3),
					height: posVertex.height 
				}
			});
*/			
	    //-------Now for calculating the arc points we will add. add one for every arcInterval in the the arcVertexAngle (vertex angle from circle center to chop points is different than angleVertex)
			var arcHdg2StartChop = getHdg (posCircleCenter,posStartChop);
			var arcHdg2EndChop = getHdg (posCircleCenter,posEndChop);
			var arcAngleVertex = Math.abs(arcHdg2StartChop-arcHdg2EndChop);
			if (arcAngleVertex > 180) {
				arcAngleVertex = 360 - arcAngleVertex;
			}
			
			var arcLength = (arcAngleVertex/360) * (2*Math.PI*radius); //% of circle * circle radius
			var arcPointCount = Math.floor(arcAngleVertex/arcInterval); //rounds down to nearest integer		
			var arcHeightChg = posStartChop.height - posEndChop.height;

			/*
			console.log("arcAngleVertex: " + arcAngleVertex);
			console.log("arcLength: " + arcLength);
			console.log("arcInterval: " + arcInterval);
			console.log("arcPointCount: " + arcPointCount);
			console.log("arcHdg2StartChop: " + arcHdg2StartChop);
			console.log("arcHdg2EndChop: " + arcHdg2EndChop);
			
			console.log("posStartChop.height: " + posStartChop.height);
			console.log("posEndChop.height: " + posEndChop.height);
			*/
			
			//its easiest to create a new array. Start by adding start point and start chop point

			posArrayReturn.push(posStartChop);
			//now calc and add interpolated arc points
			for (var i=1; i <= arcPointCount; i++) {
				var hdgTemp;
				var arcLengthTemp = (i*arcInterval/360) * (2*Math.PI*radius);	
				heightTemp = posStartChop.height - arcHeightChg*(arcLengthTemp/arcLength); //interpolate height change from vertex to disChop and subtract from vertex height

				//ie if headings don't cross over north from 359 to 0 or vice versa
				if (Math.abs(arcHdg2StartChop - arcHdg2EndChop)<180){ 
					if (arcHdg2StartChop < arcHdg2EndChop){
						hdgTemp = arcHdg2StartChop + i * arcInterval; //move clockwise around arc if heading to arc start < heading to arc end and it doesn't cross over north (from 0 to 359)
					} else {
						hdgTemp = arcHdg2StartChop - i * arcInterval;
					}
				//if start and end heading do pass over north	
				} else {
					if (arcHdg2StartChop < arcHdg2EndChop){
						hdgTemp = arcHdg2StartChop - i * arcInterval; //move clockwise around arc if heading to arc start < heading to arc end and it doesn't cross over north (from 0 to 359)
					} else {
						hdgTemp = arcHdg2StartChop + i * arcInterval;
					}
				}
				
				//if hdgTemp is a value >360 or <0 we need to fix it
				if (hdgTemp >360) {(hdgTemp = hdgTemp-360);}
				if (hdgTemp <0) {(hdgTemp = hdgTemp+360);}
				//console.log("hdgTemp: " + hdgTemp + " heightTemp: " + heightTemp);
			
				var posTemp = pos_shift(posCircleCenter,hdgTemp,radius, heightTemp);
				posArrayReturn.push(posTemp); //add to array
					
			} // end for, adding arc points
			
			posArrayReturn.push(posEndChop);
		} //end for posArray loop
       
		//console.log("posArray: " + posArray);
        //console.log("posArray[posArray.length-1]: " + posArray[posArray.length-1]);
        //console.log("posArray.length: " + posArray.length);
        //console.log("posArrayReturn.length: " + posArrayReturn.length);
		//console.log("posArrayReturn: " + posArrayReturn);

        posArrayReturn.push(posArray[posArray.length-1]); //for loop ends before last point, so needs to be added manually
		
		if (posArrayReturn.length < posArray.length){
			return posArray;
		} else {
			return posArrayReturn;
		}
		
	} //end function

    //#endregion

//#region --- Fixed Locations ---
    //----------------------------------------------  Fixed Locations ------------------------------------------------
    //----------------------------------------------------------------------------------------------------------------

	console.log ("---------fixed locations");
	
	//Fixed Locations on the ground	
		var pos_TheMan = Cesium.Cartographic.fromDegrees(-119.2066,40.7866,0);
		var pos_FrogPond = Cesium.Cartographic.fromDegrees(-119.173749,40.746755,0);
		var pos_Gerlach = Cesium.Cartographic.fromDegrees(-119.356615,40.652272,0);
		var pos_Sulphur = Cesium.Cartographic.fromDegrees(-118.687067,40.873546,0);
        var pos_Empire = Cesium.Cartographic.fromDegrees(-119.34088454958261,40.577340107836015,0);
		 
		//var pos_Landing = Cesium.Cartographic.fromDegrees(-119.210558,40.762577,playaElev); //Chevron in Landing runway in prevailing pattern (middle of runway width)
		//var pos_Takeoff = Cesium.Cartographic.fromDegrees(-119.215555,40.761804,playaElev); //Takeoff threshold - prevailing wind  (middle of runway width)
		
		var pos_Rail1 = Cesium.Cartographic.fromDegrees(-119.346947,40.654794,playaElev+30);
		var pos_Rail2 = Cesium.Cartographic.fromDegrees(-119.263081,40.704254,playaElev+30);
		var pos_Rail3 = Cesium.Cartographic.fromDegrees(-119.177997,40.748044,playaElev+30);
		var pos_Rail4 = Cesium.Cartographic.fromDegrees(-118.898918,40.856830,playaElev+30);

		var pos_Car1 = Cesium.Cartographic.fromDegrees(-119.277779,40.753842,playaElev+10);
		var pos_Car2 = Cesium.Cartographic.fromDegrees(-119.262859,40.744785,playaElev+10);
		var pos_Car3 = Cesium.Cartographic.fromDegrees(-119.260598,40.744214,playaElev+10);
		var pos_Car4 = Cesium.Cartographic.fromDegrees(-119.259025,40.744693,playaElev+10);
		var pos_Car5 = Cesium.Cartographic.fromDegrees(-119.241564,40.760891,playaElev+10);
		var pos_Car6 = Cesium.Cartographic.fromDegrees(-119.240000,40.761589,playaElev+10);
		var pos_Car7 = Cesium.Cartographic.fromDegrees(-119.237805,40.761126,playaElev+10);
		var pos_Car8 = Cesium.Cartographic.fromDegrees(-119.234413,40.758550,playaElev+10);
		var pos_Car9 = Cesium.Cartographic.fromDegrees(-119.231278,40.758242,playaElev);
		var pos_Car10 = Cesium.Cartographic.fromDegrees(-119.229684,40.759472,playaElev); //don't elevate or it will look weird in the airspace tour when it gets close to ground on takeoff runway
	

	//Fixed Positions in the Air for Camera
		//Camera Positions - Prevailing Wind
		var camTopLLH = Cesium.Cartographic.fromDegrees(-119.209385,40.765231,21000);
		var camTopHPR = [360,-90,0];
		var camTopSideLLH = Cesium.Cartographic.fromDegrees(-119.176615,40.671889,11000);
		var camTopSideHPR = [350,-42,0];
        var camInboundLLH = Cesium.Cartographic.fromDegrees(-119.41332776607726,40.61822989762986,5500); 
		var camInboundHPR = [55,-18,0];
		var camFPSouthLLH = Cesium.Cartographic.fromDegrees(-119.172559,40.692158,7000);
		var camFPSouthHPR = [340,-37,0];
		var camPatternLLH = Cesium.Cartographic.fromDegrees(-119.2100502378841,40.67149987717326,6200);
		var camPatternHPR = [6,-32,0];
		var camFPNorthLLH = Cesium.Cartographic.fromDegrees(-119.1915240,40.7749311,2410);
		var camFPNorthHPR = [155,-26.4,0];
		var camTakeoffLLH = Cesium.Cartographic.fromDegrees(-119.19696007284895,40.764893340936574,1643);
		var camTakeoffHPR = [249,-2,0];
		var camTurnScenicLLH = Cesium.Cartographic.fromDegrees(-119.24828203303032,40.713482020101544,4265);
		var camTurnScenicHPR = [351,-35,0];
		var camScenic1LLH = Cesium.Cartographic.fromDegrees(-119.29062336636552,40.79728124092942,5619);
		var camScenic1HPR = [104,-34,0];
		var camScenic2LLH = Cesium.Cartographic.fromDegrees(-119.242012,40.845580,5100);
		var camScenic2HPR = [155,-30,0];
		var camScenic3LLH = Cesium.Cartographic.fromDegrees(-119.142761,40.82995,5100);
		var camScenic3HPR = [225,-30,0];
		var camScenicRazor1LLH = Cesium.Cartographic.fromDegrees(-119.142761,40.82995,5100);
		var camScenicRazor1HPR = [188,-30,0];
		var camScenicRazor2LLH = Cesium.Cartographic.fromDegrees(-119.1636001425743,40.685629724400535,2209);
        var camScenicRazor2HPR = [15,1,360];
        var camScenicRazor3LLH = Cesium.Cartographic.fromDegrees(-119.19602509069341,40.70947401650641,3267);
		var camScenicRazor3HPR = [24,-16,0];

	
		//Camera Positions - Alternate Pattern
		var camTopSideLLH_Alt = Cesium.Cartographic.fromDegrees(-119.17990565571274,40.66392905048476,10997);
		var camTopSideHPR_Alt = [350,-42,0];
		var camDwToScenicLLH_Alt = Cesium.Cartographic.fromDegrees(-119.13498691399107,40.74524064661797,4663);
		var camDwToScenicHPR_Alt = [291,-32,360];
		var camDepartLLH_Alt = Cesium.Cartographic.fromDegrees(-119.10107113192333,40.80945836302446,4773);
		var camDepartHPR_Alt = [244,-28,0];
		var camInboundLLH_Alt = Cesium.Cartographic.fromDegrees(-119.3629222814961,40.727765713018705,9601);
		var camInboundHPR_Alt =[85,-34,0];
		var camScenicRazor1LLH_Alt = Cesium.Cartographic.fromDegrees(-119.06570494185102,40.78547231801494,3403);
		var camScenicRazor1HPR_Alt = [265,-14,360];
		
		
	// Camera Tour Paths. LLH line is lon, lat, hdg. HPR is corresponding head, pitch, roll. # of LLH and HPR points must be equal
	// for interactive website
		//Prevailing Pattern (repeated positions act to "pause" the animation for the length of the "duration" variable)
		var camTourArrayLLH = [camTopLLH,camInboundLLH,pause,camPatternLLH,pause,camTakeoffLLH,camTurnScenicLLH,camScenic1LLH,camScenic2LLH,camScenic3LLH,camScenicRazor1LLH,camScenicRazor2LLH,camScenicRazor3LLH,pause,camTopLLH];
		var camTourArrayHPR = [camTopHPR,camInboundHPR,pause,camPatternHPR,pause,camTakeoffHPR,camTurnScenicHPR,camScenic1HPR,camScenic2HPR,camScenic3HPR,camScenicRazor1HPR,camScenicRazor2HPR,camScenicRazor3HPR,pause,camTopHPR];
	
		//Alternate Pattern
		var camTourArrayLLH_Alt = [camDwToScenicLLH_Alt,camDepartLLH_Alt,camInboundLLH_Alt,pause,pause,camTopSideLLH_Alt];
		var camTourArrayHPR_Alt = [camDwToScenicHPR_Alt,camDepartHPR_Alt,camInboundHPR_Alt,pause,pause,camTopSideHPR_Alt];
	
	// for making the video only
		// Prevailing Pattern
		var camTourArrayLLHManual = [camTopLLH,camTopSideLLH,hide,show,camInboundLLH,camPatternLLH,camTakeoffLLH,camTurnScenicLLH,camScenic1LLH,camScenic2LLH,camScenic3LLH,camScenicRazor1LLH,camScenicRazor2LLH,camScenicRazor3LLH,camTopLLH];
		var camTourArrayHPRManual = [camTopHPR,camTopSideHPR,hide,show,camInboundHPR,camPatternHPR,camTakeoffHPR,camTurnScenicHPR,camScenic1HPR,camScenic2HPR,camScenic3HPR,camScenicRazor1HPR,camScenicRazor2HPR,camScenicRazor3HPR,camTopHPR];
	
		//Alternate Pattern
		var camTourArrayLLHManual_Alt = [camDwToScenicLLH_Alt,camDepartLLH_Alt,camInboundLLH_Alt,camTopSideLLH_Alt];
		var camTourArrayHPRManual_Alt = [camDwToScenicHPR_Alt,camDepartHPR_Alt,camInboundHPR_Alt,camTopSideHPR_Alt];
//#endregion

//----------------------------------------------  Calculated Locations ------------------------------------------------
//---------------------------------------------------------------------------------------------------------------------
	console.log ("--------calculated locations");
	//http://www.acscdg.com  good site for getting headings 
	//All headings are in degrees. All distances are in meters
	
	//*******REMEMBER: IN CESIUM ITS LONGITUDE/LATITUDE (not latitude/longitude)*******

	//Get Pentagon corner locations. Build from the location of the man and the heading and distance to point 1 of the pentagon    
		var pos_Pent1 = Cesium.Cartographic.fromDegrees(-119.235837,40.783027, playaElev);
		var hdg_Pent1 = getHdg (pos_TheMan,pos_Pent1);
		var pent1Dist = getDist (pos_TheMan,pos_Pent1);
		var pos_Pent2 = pos_shift (pos_TheMan, hdg_Pent1+72*1, pent1Dist, playaElev);
		var pos_Pent3 = pos_shift (pos_TheMan, hdg_Pent1+72*2, pent1Dist, playaElev);
		var pos_Pent4 = pos_shift (pos_TheMan, hdg_Pent1+72*3, pent1Dist, playaElev);
		var pos_Pent5 = pos_shift (pos_TheMan, hdg_Pent1+72*4, pent1Dist, playaElev);



		console.log("pos_TheMan - Lon/Lat " + Cesium.Math.toDegrees(pos_TheMan.longitude) + " / " + Cesium.Math.toDegrees(pos_TheMan.latitude));
		console.log("pos_Pent1 - Lon/Lat " + Cesium.Math.toDegrees(pos_Pent1.longitude) + " / " + Cesium.Math.toDegrees(pos_Pent1.latitude));
		console.log("pos_Pent4 - Lon/Lat " + Cesium.Math.toDegrees(pos_Pent4.longitude) + " / " + Cesium.Math.toDegrees(pos_Pent4.latitude));
		console.log ("hdg_Pent1 = " + hdg_Pent1 +", pent1Dist = " +pent1Dist);
		console.log ("pent4 to pent 5 Hdg = " + getHdg(pos_Pent4,pos_Pent5));
	
	//Runway Locations
		var pos_Takeoff = pos_shift (pos_Pent5, 210, 0.4*mi2m,playaElev); //Chevron in Landing runway in prevailing pattern (middle of runway width)
		var pos_Landing = pos_shift (pos_Pent5, 82, 0.9*mi2m,playaElev); //Takeoff threshold - prevailing wind  (middle of runway width)
		//4 corners of landing and takeoff runways
		var landing1 = pos_shift (pos_Landing, hdg_runway+90, dis_runwayWidth/2,playaElev); //northeast corner
		var landing2 = pos_shift(landing1, hdg_runway-90, dis_runwayWidth,playaElev); //southeast corner
		var landing3 = pos_shift(landing2, hdg_runway   , dis_runwayLength,playaElev); //southwest corner
		var landing4 = pos_shift(landing1, hdg_runway   , dis_runwayLength,playaElev); //northwest corner
		var takeoff1 = pos_shift(pos_Takeoff, hdg_runway+90, dis_runwayWidth/2,playaElev); //northeast corner
		var takeoff2 = pos_shift(takeoff1, hdg_runway-90, dis_runwayWidth,playaElev); // southeast corner
		var takeoff3 = pos_shift(takeoff2, hdg_runway   , dis_runwayLength,playaElev); //southwest corner
		var takeoff4 = pos_shift(takeoff1, hdg_runway   , dis_runwayLength,playaElev);  //northwest corner
		var ulAreaCenter = pos_shift(pos_Pent5,hdg_dis_ulRunway[0],hdg_dis_ulRunway[1],playaElev);

	//Flight Path Points
		// Scenic Pattern Points
		console.log ("Scenic Pattern Points");
        var dis_scenic = 300;

        var scenic1 = pos_shift(pos_Pent1,getHdg(pos_TheMan,pos_Pent1),dis_scenic,playaElev);
		var scenic2 = pos_shift(pos_Pent2,getHdg(pos_TheMan,pos_Pent2),dis_scenic,playaElev);
		var scenic3 = pos_shift(pos_Pent3,getHdg(pos_TheMan,pos_Pent3),dis_scenic,playaElev);
		var scenic4 = pos_shift(pos_Pent4,getHdg(pos_TheMan,pos_Pent4),dis_scenic,playaElev);
		var scenic5 = pos_shift(pos_Pent5,getHdg(pos_TheMan,pos_Pent5),dis_scenic,playaElev);

		var fpRail4Hdg		= getHdg(pos_FrogPond,pos_Rail4);
		var scenicDepart1   = pos_shift(scenic3,getHdg(scenic3,scenic4),getDist(scenic3,scenic4)/3,playaElev);
        var scenicDepart2	= pos_shift(pos_Rail3, fpRail4Hdg, 3*mi2m, playaElev);
		var scenicDepart3	= pos_shift(scenicDepart2,160,1*mi2m,playaElev);
		var scenicDepart4	= pos_shift(scenicDepart3,200,2.5*mi2m,patternAltSL);
		var scenicDepart5	= pos_shift(scenicDepart4,270,0.75*mi2m,patternAltSL);
        var scenicDepart6	= pos_shift(scenicDepart5,getHdg(scenicDepart5,pos_FrogPond),getDist(scenicDepart5,pos_FrogPond)*0.85,patternAltSL); // starting point for turn to enter downwind at 45 degrees

        //Each Ring
	
		var scenic1UL = pos_shift(scenic1,0,0,scenicAltUL);
		var scenic2UL = pos_shift(scenic2,0,0,scenicAltUL);
		var scenic3UL = pos_shift(scenic3,0,0,scenicAltUL);		
		var scenic1UL2 = pos_shift(pos_Pent1,getHdg(pos_TheMan,pos_Pent1),3000*ft2m,scenicAltUL);
		var scenic2UL2 = pos_shift(pos_Pent2,getHdg(pos_TheMan,pos_Pent2),3000*ft2m,scenicAltUL);
		var scenic3UL2 = pos_shift(pos_Pent3,getHdg(pos_TheMan,pos_Pent3),3000*ft2m,scenicAltUL);

		var scenic1SL = pos_shift(scenic1,0,0,scenicAltSL);
		var scenic2SL = pos_shift(scenic2,0,0,scenicAltSL);
		var scenic3SL = pos_shift(scenic3,0,0,scenicAltSL);
		var scenic4SL = pos_shift(scenic4,0,0,scenicAltSL);
		var scenic5SL = pos_shift(scenic5,0,0,scenicAltSL);
		var scenicDepart1SL = pos_shift(scenicDepart1,0,0,scenicAltSL);
        var scenicDepart2SL	= pos_shift(scenicDepart2,0,0,scenicAltSL);
        var scenicDepart3SL	= pos_shift(scenicDepart3,0,0,scenicAltSL);

		var scenic1FA = pos_shift(scenic1,0,0,scenicAltFA);
		var scenic2FA = pos_shift(scenic2,0,0,scenicAltFA);
		var scenic3FA = pos_shift(scenic3,0,0,scenicAltFA);
		var scenic4FA = pos_shift(scenic4,0,0,scenicAltFA);
		var scenic5FA = pos_shift(scenic5,0,0,scenicAltFA);
		var scenicDepart1FA = pos_shift(scenicDepart1,0,0,scenicAltFA);
        var scenicDepart2FA	= pos_shift(scenicDepart2,0,0,scenicAltFA);
        var scenicDepart3FA	= pos_shift(scenicDepart3,getHdg(scenicDepart2,scenicDepart3),0.25*mi2m,scenicAltFA);

		var scenic1IB = pos_shift(scenic1,0,0,scenicAltIB);
		var scenic2IB = pos_shift(scenic2,0,0,scenicAltIB);
		var scenic3IB = pos_shift(scenic3,0,0,scenicAltIB);
		var scenic4IB = pos_shift(scenic4,0,0,scenicAltIB);
		var scenic5IB = pos_shift(scenic5,0,0,scenicAltIB);
        var scenicDepart1IB = pos_shift(scenicDepart1,0,0,scenicAltIB);
		var scenicDepart2IB	= pos_shift(scenicDepart2,0,0,scenicAltIB);
        var scenicDepart3IB	= pos_shift(scenicDepart3,getHdg(scenicDepart2,scenicDepart3),0.5*mi2m,scenicAltIB);
        var scenicDepart4IB	= pos_shift(scenicDepart4,0,0,patternAltSL);

		//Scenic Departure Points
		var scenicDepartWest1hdg = getHdg(pos_Pent1,pos_Pent5);
		var scenicDepartWest1 = pos_shift(scenic1FA,scenicDepartWest1hdg,1000*ft2m,scenicAltFA);
		var scenicDepartWest2 = pos_shift(scenic1FA,250,0.25*mi2m,scenicAltFA);
		var scenicDepartWest3 = pos_shift(scenicDepartWest2,getHdg(scenicDepartWest2,pos_Gerlach),4*mi2m,scenicAltFA);

	
        //Prevailing GA pattern (railroad is downwind, than long base to final). 'landing' = landing runway, 'GA' = general av (<120kts), 'CH'=Charter (>120kts)
		//Inbound Points - From South & west - all planes follow same route
		console.log ("Inbound Points");
		
		var rail23Hdg = getHdg(pos_Rail2,pos_Rail3);

		var inbound1 = pos_shift(pos_Rail1,0,0,patternAltSL);
		var inbound2 = pos_shift(pos_Rail2,0,0,patternAltSL);	
	
	
		//Traffic Pattern & Landing - slow (SL) and fast (FA) planes separate on arriving at downwind
		console.log ("Landing / Takeoff Points");

		var patternDwBegin = pos_shift(pos_Rail2,getHdg(pos_Rail2,pos_Rail3),3*mi2m,patternAltSL);  //where downwind starts & break off to go to scenic pattern b4 land if desired
        var patternDwSeparate = pos_shift(patternDwBegin, rail23Hdg,0.75*mi2m,patternAltSL); // point on downwind by which slow and fast aircraft should be separated

        var patternDwSeparateSL= pos_shift(patternDwSeparate,rail23Hdg-90,dis_railPattern,patternAltSL);
        var patternDwSeparateFA= pos_shift(patternDwSeparate,rail23Hdg+90,dis_railPattern,patternAltFA);

		var patternBase = pos_shift(pos_Rail3,getHdg(pos_Rail3,pos_Rail4),0.5*mi2m,playaElev+30);
		var patternBaseSL = pos_shift(patternBase,getHdg(pos_Rail3,pos_Rail4)-90,dis_railPattern, patternAltSL); //point where slow planes turn base
		var patternBaseFA = pos_shift(patternBase,getHdg(pos_Rail3,pos_Rail4)+90,dis_railPattern, patternAltSL); //point where fast planes turn base
			patternBaseFA = pos_shift(patternBaseFA,getHdg(pos_Rail3,pos_Rail4),3000*ft2m, patternAltFA); //point where fast planes turn base
		var patternFinalSL	= pos_shift(pos_Landing,hdg_runway-180,dis_upwind/2,playaElev+300*ft2m); // point where Slow planes turn final
		var patternFinalFA	= pos_shift(pos_Landing,hdg_runway-180,dis_upwind,  playaElev+300*ft2m); //point where charter aircraft turn final

        var patternDwScenicEnter= pos_shift(patternBaseFA,getHdg(patternBaseFA,patternDwSeparateFA),800,patternAltFA); // point where you enter downwind from scenic transition to pattern

		var takeoffT = pos_shift(takeoff4,hdg_runway-90 , 100*ft2m, playaElev);				//gets us to middle of runway
			takeoffT = pos_shift(takeoffT,hdg_runway-180, 1000*ft2m, playaElev);			//Takeoff Point
		var takeoffU = pos_shift(takeoffT,hdg_runway , 0.75*mi2m, playaElev+500*ft2m);		//upwind - fly runway heading for 2 miles
		var takeoffST = pos_shift(takeoffT,hdg_runway , 1.25*mi2m, playaElev+500*ft2m);		///scenic turn - fly runway heading for 2 miles
		var takeoffDepart1 = pos_shift(takeoffST,getHdg(takeoffST,pos_Gerlach), 2.0*mi2m, playaElev+2500*ft2m);	//Takeoff Marker
		//var takeoffDepart2 = pos_shift(takeoffDepart1,getHdg(takeoffDepart1,pos_Gerlach), 1.5*mi2m, playaElev+1000);	//Takeoff Marker	
		
		
		//Inbound Points - From North & east
		var inboundGAnorth = pos_shift(pos_Pent2,getHdg(pos_Pent1,pos_Pent2)-(360/(5-1)/2),2*mi2m,7000*ft2m); //divid 360 by number of sides (5 for pent) less 1
		var inboundGAeast = pos_shift(pos_Pent3,getHdg(pos_Pent2,pos_Pent3)-(360/(5-1)/2),2*mi2m,7000*ft2m);
	

	//Alternate Pattern Points- Inbound Points ... basically the Prevailing pattern's takeoff departure path but at the inbound altitude
		//Inbound
		console.log ("Alt Inbound Pattern Points");
		var inbound1_Alt = pos_shift(takeoffDepart1,getHdg(takeoffDepart1,pos_Gerlach), 1.5*mi2m, playaElev+1000);;
		var touchdown_Alt = takeoffT;
	
		//Landing Pattern Points
		var final_Alt = pos_shift(takeoffT, hdg_runway, dis_upwind, playaElev+300*ft2m);
		var takeoff_Alt = pos_Landing;
		var crosswind_Alt = pos_shift(takeoff_Alt, hdg_runway-180, dis_upwind, patternAltSL); //end of upwind...ie point where you turn crosswind
		var downwind_Alt = pos_shift(crosswind_Alt, hdg_runway-90, dis_crosswind, patternAltSL); //end of crosswind...ie point where you turn downwind
		var downwindToScenic_Alt = pos_shift(downwind_Alt, rail23Hdg+180, dis_upwind+dis_runwayLength*0.75, patternAltSL); //downwind point where you turn towards pattern
		var scenicToDownwind_Alt = pos_shift(downwind_Alt, rail23Hdg+180, dis_upwind+dis_runwayLength*1.25, patternAltSL); // point where you re-join the downwind after scenic.	
		var base_Alt = pos_shift(downwind_Alt, rail23Hdg+180, dis_upwind*2+dis_runwayLength*2, patternAltSL);
		
		var baseDepart_Alt = pos_shift(base_Alt, 0, 0, playaElev+1000);
		var departEast_Alt = pos_shift(crosswind_Alt, hdg_runway-180, 4*mi2m, playaElev+3000); //for eastbound departure	
		var departWest_Alt = pos_shift(inbound1, 0, 0, playaElev+2000); //for westbound departure			
		var scenicDepart6_Alt = pos_shift(pos_FrogPond, 0, 0, playaElev+458); //point over railroad


	//Final Car Point (Point halfway between pentagon point 1 and 5)
		console.log ("Remaining Points");
		var dist15 = getDist(pos_Pent1,pos_Pent5);
		var hdg15 = getHdg(pos_Pent1,pos_Pent5);
		var mid15 = pos_shift(pos_Pent1,hdg15,dist15/2,playaElev);
		var pos_Car11 = Cesium.Cartographic.fromRadians(mid15.longitude,mid15.latitude,playaElev);




// ------------------------------------------- Labels ---------------------------------------------
//-------------------------------------------------------------------------------------------------
console.log ("-----------labels");

	//addLabel (takeoffDepart2.longitude, takeoffDepart2.latitude, "Depart", playaElev+1000,0,0);

	//Label Points
		var labelHdgUL = getHdg(pos_Pent1, takeoffU);
		var labelHdgSL = getHdg(pos_Pent1, pos_Pent2);
		var labelHdgFA = getHdg(pos_Pent2, pos_Pent3);
		var labelHdgIBs = getHdg(pos_Pent1, inbound2);
		var labelHdgIB = getHdg(pos_FrogPond, inbound2);

		var labelUL = pos_shift(pos_Pent1,labelHdgUL,4000*ft2m,playaElev +305);
		var labelSL = pos_shift(pos_Pent1,labelHdgSL,dist15/2,playaElev +458);
		var labelFA = pos_shift(pos_Pent2,labelHdgFA,dist15/2,playaElev +605);
		var labelIBs = pos_shift(pos_Pent1,labelHdgIBs,20000*ft2m,playaElev +915);
		var labelIB = pos_shift(pos_FrogPond,labelHdgIB,20000*ft2m,playaElev +915/2);
	
    //Now add the labels!!!
        addLabel (pos_Pent1.longitude, pos_Pent1.latitude, "1", playaElev+100,-50,0);
        addLabel (pos_Pent2.longitude, pos_Pent2.latitude, "2", playaElev+100,0,-5);
        addLabel (pos_Pent3.longitude, pos_Pent3.latitude, "3", playaElev+100,0,-5);
        addLabel (pos_Pent4.longitude, pos_Pent4.latitude, "4", playaElev+100,0,-5);
        addLabel (pos_Pent5.longitude, pos_Pent5.latitude, "5", playaElev+100,0,-5);


        addLabel (inbound1.longitude, inbound1.latitude, "Inbound",inbound1.height,0,0);
        addLabel (takeoffDepart1.longitude, takeoffDepart1.latitude, "Departing",takeoffDepart1.height,0,0);

        addLabel (pos_Rail2.longitude, pos_Rail2.latitude, "Rail Road", playaElev+100,0,0);

//------------------------------------------------ Create Flight Paths --------------------------------------------------
//-----------------------------------------------------------------------------------------------------------------------
console.log ("-----------flight paths");
	
	//First Create a series out of the points defined above. Next we will turn them into flight paths
		var carRoad = [pos_Car1,pos_Car2,pos_Car3,pos_Car4,pos_Car5,pos_Car6,pos_Car7,pos_Car8,pos_Car9,pos_Car10,pos_Car11];
		var railRoad = [pos_Rail1,pos_Rail2,pos_Rail3, pos_Rail4];	
		
		//Prevailing Pattern
		var depart   = [takeoffT,  takeoffU,takeoffST,takeoffDepart1];
		var inboundSL = [inbound1,inbound2,patternDwBegin,patternDwSeparateSL,patternBaseSL,patternFinalSL,pos_Landing];
		var inboundFA = [inbound1,inbound2,patternDwBegin,patternDwSeparateFA,patternBaseFA,patternFinalFA,pos_Landing];
		var inboundNorth = [inboundGAnorth,scenic2IB,scenic3IB];
		var inboundEast = [inboundGAeast,scenic3IB,scenicDepart1IB];
		var scenicUL = [ulAreaCenter,scenic1UL,scenic2UL,scenic3UL,scenic3UL2,scenic2UL2,scenic1UL2,ulAreaCenter];
		var scenicSL = [takeoffT,  takeoffU,takeoffST,scenic1SL,scenic2SL,scenic3SL,scenic4SL,scenic5SL,scenic1SL,scenic2SL,scenic3SL,scenicDepart1SL,scenicDepart2SL,scenicDepart3SL,scenicDepart4,scenicDepart5,scenicDepart6,patternDwScenicEnter];
		var scenicFA = [takeoffT,  takeoffU,takeoffST,scenic1FA,scenic2FA,scenic3FA,scenic4FA,scenic5FA,scenic1FA,scenic2FA,scenic3FA,scenicDepart1FA,scenicDepart2FA,scenicDepart3FA,scenicDepart4,scenicDepart5,scenicDepart6,patternDwScenicEnter];
		var scenicIB = [inbound1,inbound2,patternDwBegin, scenic5IB, scenic1IB,scenic2IB,scenic3IB,scenic4IB,scenic5IB,scenic1IB,scenic2IB,scenic3IB,scenicDepart1IB,scenicDepart2IB,scenicDepart3IB,scenicDepart4IB,scenicDepart5];
		var scenicDepartWest = [scenicDepartWest1,scenic1FA,scenicDepartWest2,scenicDepartWest3];
	
		
		//Alternate Pattern	
		var departEast_Alt = [takeoff_Alt,crosswind_Alt,departEast_Alt];
		var departWest_Alt = [takeoff_Alt,crosswind_Alt,downwind_Alt,base_Alt,departWest_Alt];
		var inboundSL_Alt = [inbound1_Alt,final_Alt,touchdown_Alt];
		var inboundNorth_Alt = inboundNorth;
		var inboundEast_Alt = inboundEast;
		//var inboundFA_Alt = [inboundCH1_Alt,final_Alt,touchdown_Alt];
		var scenicSL_Alt = [takeoff_Alt,crosswind_Alt,downwind_Alt,downwindToScenic_Alt,scenic5SL,scenic1SL,scenic2SL,scenic3SL,scenic4SL,scenic5SL,scenic1SL,scenic2SL,scenic3SL,scenicDepart1SL,scenicDepart2SL,scenicDepart3SL,scenicDepart4,scenicDepart5,scenicDepart6_Alt,scenicToDownwind_Alt,base_Alt,final_Alt,touchdown_Alt];
		var scenicFA_Alt = [takeoff_Alt,crosswind_Alt,downwind_Alt,downwindToScenic_Alt,scenic5FA,scenic1FA,scenic2FA,scenic3FA,scenic4FA,scenic5FA,scenic1FA,scenic2FA,scenic3FA,scenicDepart1FA,scenicDepart2FA,scenicDepart3FA,scenicDepart4,scenicDepart5,scenicDepart6_Alt,scenicToDownwind_Alt,base_Alt,final_Alt,touchdown_Alt];
		var scenicIB_Alt = [inbound1_Alt,scenic1IB,scenic2IB,scenic3IB,scenic4IB,scenic5IB,scenic1IB,scenic2IB,scenic3IB,scenicDepart1IB,scenicDepart2IB,scenicDepart3IB,scenicDepart4IB,scenicDepart5];
		
	//Now animate the paths

	//Draws Prevailing Flight Paths!!! 
		//(pointArray,speed,color,name,numPlanes,path group, plane group)
		//want 4 planes in each scenic pattern at any given time
		console.log ("-----------create flight paths");
				
		flightPath(scenicUL,60, Cesium.Color.PURPLE,'scenicUL',4, pathEntities,planeEntities);
		flightPath(scenicSL,90, Cesium.Color.DARKORANGE,'scenicSL',4, pathEntities,planeEntities);
		flightPath(scenicFA,120,Cesium.Color.DARKORANGE, 'scenicFA',4, pathEntities,planeEntities);
		flightPath(scenicIB,120,Cesium.Color.GREEN,'scenicIB',4, pathEntities,planeEntities);
		flightPath(inboundSL, 150,Cesium.Color.GREEN, 'inboundSL',4, pathEntities,planeEntities);
		flightPath(inboundNorth, 150,Cesium.Color.GREEN, 'inboundNorth',4, pathEntities,planeEntities);
		flightPath(inboundEast, 150,Cesium.Color.GREEN, 'inboundEast',4, pathEntities,planeEntities);
		flightPath(inboundFA, 150,Cesium.Color.GREEN, 'inboundFA',4, pathEntities,planeEntities);
		flightPath(depart, 150,Cesium.Color.RED, 'depart',4, pathEntities,planeEntities);
		flightPath(scenicDepartWest, 150,Cesium.Color.RED, 'scenicDepartWest',4, pathEntities,planeEntities);
		
	//Draws Alternate Flight Paths!!! 	
		console.log ("-----------create Alt flight paths");
		flightPath(inboundSL_Alt, 150,Cesium.Color.GREEN, 'inboundGA_alt',4, pathEntities_Alt,planeEntities_Alt); 
		flightPath(inboundNorth_Alt, 150,Cesium.Color.GREEN, 'inboundGAnorth_alt',4, pathEntities_Alt,planeEntities_Alt); 
		flightPath(inboundEast_Alt, 150,Cesium.Color.GREEN, 'inboundGAeast_alt',4, pathEntities_Alt,planeEntities_Alt); 
		flightPath(departEast_Alt, 150,Cesium.Color.RED, 'departEast_alt',4, pathEntities_Alt,planeEntities_Alt); 
		flightPath(departWest_Alt, 150,Cesium.Color.RED, 'departWast_alt',4, pathEntities_Alt,planeEntities_Alt); 
		flightPath(scenicSL_Alt, 90, Cesium.Color.DARKORANGE, 'scenicSL_Alt', 4, pathEntities_Alt,planeEntities_Alt);
		flightPath(scenicFA_Alt, 90, Cesium.Color.DARKORANGE, 'scenicFA_Alt', 4, pathEntities_Alt,planeEntities_Alt);
		flightPath(scenicIB_Alt,120,Cesium.Color.GREEN,'scenicIB_Alt',4, pathEntities_Alt,planeEntities_Alt);

//------------------------------------------------ Create Fixed Objects --------------------------------------------------
//------------------------------------------------------------------------------------------------------------------
	console.log ("-----------create fixed objects");
	
	//Build Frog Pond
	var positionFP = [Cesium.Cartographic.fromRadians(pos_FrogPond.longitude,pos_FrogPond.latitude)];
	//var promiseFP = Promise.resolve(Cesium.sampleTerrain(viewer.terrainProvider, 11, positionFP));
	
	//promiseFP.then(function(valueFP) {  //when height is retrieved do the rest
		viewer.entities.add({
			parent : permanentEntities,
			position : Cesium.Cartesian3.fromRadians(pos_FrogPond.longitude, pos_FrogPond.latitude),
			ellipse : {
				semiMinorAxis : 200,
				semiMajorAxis : 200,
				outline : true,
				outlineColor : Cesium.Color.YELLOW,
				outlineWidth : 1,
				material : Cesium.Color.fromAlpha(Cesium.Color.GREEN,0.3),
				height: playaElev+10, //positionFP[0].height
				extrudedHeight : patternAltSL-200
			}
		});
		addLabel (pos_FrogPond.longitude, pos_FrogPond.latitude, "Frog Pond", positionFP[0].height+100,0,0);
	//});

	//Draw Landing Runway Chevrons
	var chevronTop = pos_shift(landing1,hdg_runway-180,400*ft2m);
	var chevronMid = pos_shift(pos_Landing,hdg_runway-180,200*ft2m);
	var chevronBot = pos_shift(landing2,hdg_runway-180,400*ft2m);
	
	var chevron = viewer.entities.add({
		parent : permanentEntities,
		name : 'landing chevron',
		corridor : {
			vertexFormat : Cesium.VertexFormat.POSITION_ONLY,
			positions : Cesium.Cartesian3.fromRadiansArray([chevronTop.longitude,chevronTop.latitude,
															chevronMid.longitude,chevronMid.latitude,
															chevronBot.longitude,chevronBot.latitude]),
			height : playaElev+10,
			cornerType: Cesium.CornerType.MITERED,
			material : Cesium.Color.fromAlpha(Cesium.Color.BLACK,1.0),
			width : 60*ft2m
		}
	});
	
	//Build Landing Runway. points are clockwise.
	var positionLR = [Cesium.Cartographic.fromRadians(landing1.longitude, landing1.latitude)]; //gets height of terrain (asynchronos) without relying on WebGL
	//var promiseLR = Promise.resolve(Cesium.sampleTerrain(viewer.terrainProvider, 11, positionLR)); //gets height of terrain (asynchronos) without relying on WebGL
	
	//promiseLR.then(function(valueLR) {  //when height is retrieved do the rest
	  var landingObj=  viewer.entities.add({
			parent : permanentEntities,
			polygon : {
				hierarchy: new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromRadiansArray([landing1.longitude,landing1.latitude,
																						   landing2.longitude,landing2.latitude,
																						   landing3.longitude,landing3.latitude,
																						   landing4.longitude,landing4.latitude])),
				height : playaElev+10, //positionLR[0].height+20
				outline : true,
				outlineColor : Cesium.Color.DARKGREY,
				outlineWidth : 2,
				fill : true,
				material : Cesium.Color.fromAlpha(Cesium.Color.BLACK,1.0)
			}
		});
		//addLabel (landing1.longitude, landing1.latitude, "Landing", positionLR[0].height+100,0,5);
	//});
	console.log ("-----------landing runway");	


	//Build Takeoff Runway. points are clockwise.
	var positionTR = [Cesium.Cartographic.fromRadians(takeoff1.longitude, takeoff1.latitude)]; //gets height of terrain (asynchronos) without relying on WebGL
	//var promiseTR = Promise.resolve(Cesium.sampleTerrain(viewer.terrainProvider, 11, positionTR));  //gets height of terrain (asynchronos) without relying on WebGL
	
	//promiseTR.then(function(valueTR) {  //when height is retrieved do the rest
		var takeoffObj=  viewer.entities.add({
			parent : permanentEntities,
			polygon : {
				hierarchy: new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromRadiansArray([takeoff1.longitude,takeoff1.latitude,
																						   takeoff2.longitude,takeoff2.latitude,
																						   takeoff3.longitude,takeoff3.latitude,
																						   takeoff4.longitude,takeoff4.latitude])),
				height : playaElev+10, //positionTR[0].height+20
				outline : true,
				outlineColor : Cesium.Color.DARKGREY,
				outlineWidth : 2,
				fill : true,
				material : Cesium.Color.fromAlpha(Cesium.Color.BLACK,1.0)
			}
		});

		//addLabel (takeoff1.longitude, takeoff1.latitude, "Takeoff", positionTR[0].height+100,0,0);
	//});
	console.log ("-----------takeoff runway");	
	
	//Build Ultra Light Area. points are clockwise.
    var positionUL = [Cesium.Cartographic.fromRadians(ulAreaCenter.longitude, ulAreaCenter.latitude)];
    //var promiseUL = Promise.resolve(Cesium.sampleTerrain(viewer.terrainProvider, 11, positionUL));
    
    //promiseUL.then(function(valueUL) {  //when height is retrieved do the rest
		var ulArea = viewer.entities.add({
			parent : permanentEntities,
			name : 'UL Area',
			position: Cesium.Cartesian3.fromRadians(ulAreaCenter.longitude, ulAreaCenter.latitude, positionUL[0].height),
			box : {
				dimensions : new Cesium.Cartesian3(2000*ft2m, 1000*ft2m, 0),
				material : Cesium.Color.PURPLE.withAlpha(0.3),
				outline : true,
				outlineColor : Cesium.Color.BLACK
			}
		});      
        //addLabel (ulAreaCenter.longitude, ulAreaCenter.latitude, "UL", positionUL[0].height+150,-375,0);
    //});


	
	//Car Path
	var carRoadCartesian = Cesium.Ellipsoid.WGS84.cartographicArrayToCartesianArray(carRoad);
	var entityCR = viewer.entities.add({
		parent : permanentEntities,
		name : 'Car Tracks',
		polyline : {
			positions : carRoadCartesian,
			width : 5,
			material: Cesium.Color.fromAlpha(Cesium.Color.DARKGOLDENROD,0.5)
		}
	});
	console.log ("-----------car path");	
		

	//Rail Path
	var railRoadCartesian = Cesium.Ellipsoid.WGS84.cartographicArrayToCartesianArray(railRoad);
	var entityRR = viewer.entities.add({
		parent : permanentEntities,
		name : 'Rail Tracks',
		polyline : {
			positions : railRoadCartesian,
			width : 5,
			material: Cesium.Color.fromAlpha(Cesium.Color.BLACK,0.75)
			//material : new Cesium.PolylineOutlineMaterialProperty({
				//color : Cesium.Color.fromAlpha(Cesium.Color.DARKGOLDENROD,0.5)
				//outlineWidth : 2,
				//outlineColor : Cesium.Color.BLACK
			//})
		}
	});
	console.log ("-----------rail path");

	//Pentagon
		//var pentagon = [pos_Pent1,pos_Pent2,pos_Pent3,pos_Pent4,pos_Pent5,pos_Pent1];
		var pentagonObj=  viewer.entities.add({
            parent : permanentEntities,
			polygon : {
                hierarchy: new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromRadiansArray([pos_Pent1.longitude,pos_Pent1.latitude,
                                                                                           pos_Pent2.longitude,pos_Pent2.latitude,
                                                                                           pos_Pent3.longitude,pos_Pent3.latitude,
																						   pos_Pent4.longitude,pos_Pent4.latitude,
																						   pos_Pent5.longitude,pos_Pent5.latitude,
                                                                                           pos_Pent1.longitude,pos_Pent1.latitude])),
                height : 0,
                outline : true,
                outlineColor : Cesium.Color.DARKGREY,
                outlineWidth : 2,
                fill : true,
                material : Cesium.Color.fromAlpha(Cesium.Color.RED,0.35),
				extrudedHeight : 10000*ft2m
            }
        });
		console.log ("-----------pentagon");	



//----------------------------------- On Screen Buttons --------------------------------------------
//--------------------------------------------------------------------------------------------------
console.log ("-----------buttons");
console.log( pos_Pent5.longitude);
	
	//Add button to view the path from the top down
	Sandcastle.addDefaultToolbarButton('View Top Down', function() {
		viewer.trackedEntity = undefined;
		//viewer.flyTo(pentagonObj,3,new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-90),25000));
		viewer.camera.flyTo({
			destination : Cesium.Cartesian3.fromRadians(pos_Pent5.longitude, pos_Pent5.latitude, 21000.0),
			orientation : {
				heading : Cesium.Math.toRadians(0.0),
				pitch : Cesium.Math.toRadians(-90.0),
				roll : 0.0
			},
			duration : 5.0 // in seconds
		});
	});

	//Add button to kick off Camera Tour
	Sandcastle.addToolbarButton('Airspace Tour', function() { //initiates the tour of the airspace
		
		if (patternInUse === 'prevailing') {
			//camFlyPath (camTourArrayLLH,camTourArrayHPR,3);  //Tour is automatic
			camFlyPathManual (camTourArrayLLHManual,camTourArrayHPRManual,3); //enable for video. click to advance tour
		}
		if (patternInUse === 'alternate') {
			//camFlyPath (camTourArrayLLH_Alt,camTourArrayHPR_Alt,3);  //Tour is automatic
			camFlyPathManual (camTourArrayLLHManual_Alt,camTourArrayHPRManual_Alt,3); //enable for video. click to advance tour
		}
	});

	//Add a combo box for selecting each interpolation mode.
	Sandcastle.addToolbarMenu([{
		text : 'Prevailing Wind Pattern',
		onselect : function() {
			console.log("switching: " + patternInUse + " pattern is active");
			
			pathEntities_Alt.show = false; //Hide alternate pattern flight paths 
			planeEntities_Alt.show = false; //Hide alternate pattern planes
			pathEntities.show = true; //show prevailing pattern flight paths 
			planeEntities.show = true; //show prevailing pattern planes
			// new Cesium.ConstantProperty(false);
			patternInUse = "prevailing";
			console.log(patternInUse + " is now active");
		}
	}, {
		text : 'Alternate Wind Pattern',
		onselect : function() {
			console.log("switching: " + patternInUse + " pattern is active");
			
			pathEntities_Alt.show = true; //show alternate pattern flight paths 
			planeEntities_Alt.show = true; //show alternate pattern planes
			pathEntities.show = false; //hide prevailing pattern flight paths 
			planeEntities.show = false; //hide prevailing pattern planes
			
			patternInUse = "alternate";
			console.log(patternInUse + " is now active");
		}
	}], 'interpolationMenu');



	// ----------------------------  Control Panel -----------------------
	//var roundCornersOn = "TRUE";
	//var debuggingModeOn = "FALSE";
	
	
//Sandcastle_End
	Sandcastle.finishedLoading();
}

if (typeof Cesium !== "undefined") {
	startup(Cesium);
} else if (typeof require === "function") {
	require(["Cesium"], startup);
}


// ----------------------------- Unused Code ---------------------------
