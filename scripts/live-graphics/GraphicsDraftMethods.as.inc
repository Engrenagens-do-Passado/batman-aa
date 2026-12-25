   /** @brief Native-admitted direct fields that this menu may edit; it never includes Stereo. */
   var GraphicsSupportedMask;
   /** @brief Latest independently read values and availability, including actual auxiliary state. */
   var GraphicsSnapshot;
   /** @brief Confirmed native baseline sent with each proposal for stale-state validation. */
   var GraphicsBaseline;
   /** @brief User-editable values, owned separately from the confirmed native baseline. */
   var GraphicsDraft;
   /** @brief Exactly one accepted request awaits a native terminal status. */
   var GraphicsPending;
   /** @brief Closed menus cannot submit, observe or close their native context twice. */
   var GraphicsClosed;
   /** @brief Native uncertain-mutation status disables further edits for this menu context. */
   var GraphicsLocked;
   /** @brief Protocol or readback failure is explicit and cannot become a successful baseline. */
   var GraphicsUnavailable;
   /** @brief Accepted draft copy remains immutable while native application is pending. */
   var GraphicsRequested;
   /** @brief Initializes a new menu draft from immediate native reads without writing settings or filling missing values. */
   function InitializeGraphicsDraft(supportedMask) {
      if(typeof(supportedMask) != "number" || Math.floor(supportedMask) !== supportedMask || supportedMask < 0 ||
         supportedMask > 14335 || (supportedMask & ~14335) != 0 || this.GraphicsPending === true) {
         throw new Error("Invalid graphics draft initialization");
      }
      this.GraphicsSupportedMask = supportedMask;
      this.GraphicsSnapshot = this.CaptureGraphicsReadState();
      this.GraphicsBaseline = this.GraphicsSnapshot.Values.slice(0,14);
      this.GraphicsDraft = this.GraphicsBaseline.slice();
      this.GraphicsPending = false;
      this.GraphicsClosed = false;
      this.GraphicsLocked = false;
      this.GraphicsUnavailable = false;
   }
   /** @brief Changes only a supported available local draft field; confirmed values remain untouched until verified completion. */
   function SetGraphicsDraftValue(field,value) {
      if(this.GraphicsClosed || this.GraphicsPending || this.GraphicsLocked || this.GraphicsUnavailable ||
         typeof(field) != "number" || Math.floor(field) !== field || field < 0 || field >= 14 ||
         (this.GraphicsSupportedMask & (1 << field)) == 0 || !this.GraphicsSnapshot.Available[field] ||
         !this.IsGraphicsReadValue(field,value)) {
         return false;
      }
      this.GraphicsDraft[field] = value;
      return true;
   }
   /** @brief Requires a complete real baseline and at least one local change; unavailable fields cannot become invented Apply context. */
   function CanApplyGraphicsDraft() {
      if(this.GraphicsClosed || this.GraphicsPending || this.GraphicsLocked || this.GraphicsUnavailable || !this.GraphicsSnapshot.Ready) {
         return false;
      }
      for(var field = 0; field < 14; field++) {
         if(this.GraphicsDraft[field] !== this.GraphicsBaseline[field]) {
            return true;
         }
      }
      return false;
   }
   /** @brief Queues exactly one complete request; Busy retains the draft without scheduling an automatic retry. */
   function SubmitGraphicsDraft() {
      if(!this.CanApplyGraphicsDraft()) {
         return false;
      }
      var request = new Array("Helen_GraphicsApply",this.GraphicsSupportedMask);
      request = request.concat(this.GraphicsBaseline,this.GraphicsDraft);
      request.push(this.GraphicsSnapshot.Values[14]);
      var status = flash.external.ExternalInterface.call(
         request[0],request[1],request[2],request[3],request[4],request[5],request[6],request[7],
         request[8],request[9],request[10],request[11],request[12],request[13],request[14],request[15],
         request[16],request[17],request[18],request[19],request[20],request[21],request[22],request[23],
         request[24],request[25],request[26],request[27],request[28],request[29],request[30]);
      if(status === 0) {
         this.GraphicsRequested = this.GraphicsDraft.slice();
         this.GraphicsPending = true;
         return true;
      }
      if(status !== 1) {
         this.GraphicsUnavailable = true;
      }
      return false;
   }
   /** @brief Observes only an accepted operation during ordinary movie frames; native success still requires matching fresh readback. */
   function ObserveGraphicsDraft() {
      if(this.GraphicsClosed || !this.GraphicsPending) {
         return;
      }
      var status = flash.external.ExternalInterface.call("Helen_GraphicsStatus");
      if(status === 1) {
         return;
      }
      this.GraphicsPending = false;
      if(status === 2 || status === 6) {
         var actual = this.CaptureGraphicsReadState();
         if(status === 2) {
            var matches = actual.Ready;
            for(var field = 0; field < 14; field++) {
               if(actual.Values[field] !== this.GraphicsRequested[field]) {
                  matches = false;
               }
            }
            if(!matches) {
               this.GraphicsUnavailable = true;
               return;
            }
            this.GraphicsDraft = actual.Values.slice(0,14);
         } else {
            for(var unchanged = 0; unchanged < 14; unchanged++) {
               if(this.GraphicsDraft[unchanged] === this.GraphicsBaseline[unchanged]) {
                  this.GraphicsDraft[unchanged] = actual.Values[unchanged];
               }
            }
         }
         this.GraphicsSnapshot = actual;
         this.GraphicsBaseline = actual.Values.slice(0,14);
      } else if(status === 7) {
         this.GraphicsLocked = true;
      } else {
         this.GraphicsUnavailable = true;
      }
   }
   /** @brief Revokes pending result delivery once when this menu is destroyed; it does not attempt to undo native changes. */
   function CloseGraphicsDraft() {
      if(this.GraphicsClosed) {
         return;
      }
      this.GraphicsClosed = true;
      this.GraphicsPending = false;
      flash.external.ExternalInterface.call("Helen_GraphicsClose");
   }
