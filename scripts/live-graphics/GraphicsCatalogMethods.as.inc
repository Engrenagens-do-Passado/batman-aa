   /** @brief Prevents repeated reads from turning explicit initialization into a catalog retry loop. */
   var GraphicsCatalogsInitialized;
   /** @brief Fresh pack-policy windowed choices; empty is meaningful only alongside successful availability. */
   var WindowedResolutionModes;
   /** @brief Fresh driver-supported fullscreen choices, never populated from windowed or configured defaults. */
   var FullscreenResolutionModes;
   /** @brief Indicates successful window-fact capture and policy validation, including a legitimate empty list. */
   var WindowedResolutionAvailable;
   /** @brief Indicates successful fullscreen capture and policy validation, including a legitimate empty list. */
   var FullscreenResolutionAvailable;
   /** @brief Explicit diagnostic for failed windowed facts or policy; does not suppress other settings. */
   var WindowedResolutionFailure;
   /** @brief Explicit diagnostic for failed driver mode capture; does not suppress windowed choices. */
   var FullscreenResolutionFailure;
   /** @brief Actual monitor desktop width, available only after a complete successful window-facts capture. */
   var DesktopActualWidth;
   /** @brief Actual monitor desktop height, never substituted with the work-area height. */
   var DesktopActualHeight;
   /** @brief Captures each independent catalog once and delegates choice construction to the supplied pack-owned TypeScript policy. */
   function InitializeGraphicsCatalogs(policy) {
      if(this.GraphicsCatalogsInitialized || policy == undefined || typeof(policy.Windowed) != "function" || typeof(policy.Fullscreen) != "function") {
         throw new Error("Invalid graphics catalog initialization");
      }
      this.GraphicsCatalogsInitialized = true;
      this.WindowedResolutionModes = new Array();
      this.FullscreenResolutionModes = new Array();
      this.WindowedResolutionAvailable = false;
      this.FullscreenResolutionAvailable = false;
      this.WindowedResolutionFailure = "";
      this.FullscreenResolutionFailure = "";
      try {
         var fullscreen = this.ReadGraphicsCatalog("Helen_GraphicsModesCapture","Helen_GraphicsModesValue",131072,2);
         this.FullscreenResolutionModes = this.LabelGraphicsModes(policy.Fullscreen(fullscreen));
         this.FullscreenResolutionAvailable = true;
      } catch(fullscreenError) {
         this.FullscreenResolutionFailure = String(fullscreenError);
      }
      try {
         var window = this.ReadGraphicsCatalog("Helen_GraphicsWindowCapture","Helen_GraphicsWindowValue",7,7);
         if(window.length != 7) {
            throw new Error("Window catalog requires seven native facts");
         }
         for(var dimension = 5; dimension < 7; dimension++) {
            if(Math.floor(window[dimension]) !== window[dimension] || window[dimension] <= 0 || window[dimension] > 2147483647) {
               throw new Error("Invalid native desktop dimensions");
            }
         }
         this.WindowedResolutionModes = this.LabelGraphicsModes(policy.Windowed(window[0],window[1],window[2],window[3],window[4]));
         this.DesktopActualWidth = window[5];
         this.DesktopActualHeight = window[6];
         this.WindowedResolutionAvailable = true;
      } catch(windowError) {
         this.WindowedResolutionFailure = String(windowError);
      }
   }
   /** @brief Reads one captured numeric snapshot exactly once; malformed count or value fails without retry or default substitution. */
   function ReadGraphicsCatalog(captureName,valueName,maximum,multiple) {
      var count = flash.external.ExternalInterface.call(captureName);
      if(typeof(count) != "number" || !isFinite(count) || Math.floor(count) !== count || count < 0 || count > maximum || count % multiple != 0) {
         throw new Error("Invalid native graphics catalog count");
      }
      var values = new Array();
      for(var index = 0; index < count; index++) {
         var value = flash.external.ExternalInterface.call(valueName,index);
         if(typeof(value) != "number" || !isFinite(value)) {
            throw new Error("Unavailable native graphics catalog value");
         }
         values.push(value);
      }
      return values;
   }
   /** @brief Copies validated policy dimensions into the existing row presentation shape without retaining mutable policy objects. */
   function LabelGraphicsModes(modes) {
      var result = new Array();
      for(var index = 0; index < modes.length; index++) {
         var mode = modes[index];
         result.push({Width:mode.Width,Height:mode.Height,Label:mode.Width + " x " + mode.Height});
      }
      return result;
   }
