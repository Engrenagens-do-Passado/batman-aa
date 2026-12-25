   /** @brief Native status/readback gate for this dedicated subtitle row, not for stock controls. */
   var SubtitleReady;
   /** @brief Exactly one accepted change awaits verified native completion. */
   var SubtitlePending;
   /** @brief Prevents duplicate context close and any late result delivery. */
   var SubtitleClosed;
   /** @brief Proposed menu state retained until matching native scale readback. */
   var SubtitleRequested;
   /** @brief Build-time policy-derived scale table; never inferred from a native address. */
   var SubtitleScales;

   /** @brief Initializes subtitle state once without persisting or changing stock controls. */
   function Init() {
      if(arguments[0] != "SubtitleSize") {
         this.Stock_Init.apply(this,arguments);
         return;
      }
      this.GameVariable = "SubtitleSize";
      this.LabelName = "Subtitle Size";
      this.Label.text = this.LabelName;
      this.Names = new Array();
      for(var i = 1; i < arguments.length; i++) {
         this.Names.push(arguments[i]);
      }
      this.SubtitleScales = @@SCALES@@;
      this.Default = @@DEFAULT@@;
      this.SubtitleClosed = false;
      this.SubtitlePending = false;
      var current = this.SubtitleStateFromScale(flash.external.ExternalInterface.call("Helen_SubtitleRead"));
      this.SubtitleReady = current != undefined && this.Names.length == this.SubtitleScales.length;
      this.State = current;
      this.Initial = current;
      this.UpdateLRMarkersReal();
   }
   /** @brief Decodes only a supported finite policy scale; absence never selects an invented default. */
   function SubtitleStateFromScale(value) {
      if(typeof(value) != "number") {
         return undefined;
      }
      for(var i = 0; i < this.SubtitleScales.length; i++) {
         if(value === this.SubtitleScales[i]) {
            return i;
         }
      }
      return undefined;
   }
   /** @brief Submits one user change; Busy does not schedule retries or overwrite the confirmed value. */
   function RequestSubtitle(state) {
      if(!this.SubtitleReady || this.SubtitlePending || this.SubtitleClosed || state == this.State ||
         state < 0 || state >= this.Names.length) {
         return;
      }
      if(this.SubtitleVisibilityState() !== true) {
         this.UpdateLRMarkersReal();
         return;
      }
      var status = flash.external.ExternalInterface.call("Helen_SubtitleChange",state);
      if(status === 0) {
         this.SubtitleRequested = state;
         this.SubtitlePending = true;
      } else if(status !== 1) {
         this.SubtitleReady = false;
      }
      this.UpdateLRMarkersReal();
   }
   /** @brief Reads immediate native status during normal movie frames, never timers or address discovery. */
   function onEnterFrame() {
      if(this.GameVariable != "SubtitleSize" || this.SubtitleClosed || !this.SubtitlePending) {
         return;
      }
      var status = flash.external.ExternalInterface.call("Helen_SubtitleStatus");
      if(status === 1) {
         return;
      }
      this.SubtitlePending = false;
      if(status === 2) {
         var current = this.SubtitleStateFromScale(flash.external.ExternalInterface.call("Helen_SubtitleRead"));
         if(current !== undefined && current === this.SubtitleRequested) {
            this.State = current;
         } else {
            this.SubtitleReady = false;
         }
      } else {
         this.SubtitleReady = false;
      }
      this.UpdateLRMarkersReal();
   }
   /** @brief Renders the confirmed state or explicit pending/unavailable label; never writes from drawing. */
   function UpdateLRMarkersReal() {
      if(this.GameVariable != "SubtitleSize") {
         this.Stock_UpdateLRMarkersReal();
         return;
      }
      var enabled = this.SubtitleVisibilityState();
      var interactive = this.SubtitleReady && !this.SubtitlePending && !this.SubtitleClosed && enabled === true;
      this.Label._alpha = enabled === true ? 100 : 40;
      this.ItemText._alpha = enabled === true ? 100 : 40;
      this.LeftClicker._visible = interactive && this.State > 0;
      this.RightClicker._visible = interactive && this.State < this.Names.length - 1;
      if(!this.SubtitleReady || this.SubtitleClosed || enabled === undefined) {
         this.ItemText.text = "Unavailable";
      } else if(this.SubtitlePending) {
         this.ItemText.text = "Applying...";
      } else {
         this.ItemText.text = this.Names[this.State];
      }
   }
   /** @brief Reads the stock subtitle flag without inventing an enabled default when the engine returns an invalid value. */
   function SubtitleVisibilityState() {
      var enabled = flash.external.ExternalInterface.call("FE_GetSubtitles");
      if(enabled === true || enabled === 1) {
         return true;
      } else if(enabled === false || enabled === 0) {
         return false;
      }
      return undefined;
   }
   /** @brief Subtitle persistence belongs to the approved native transaction; only stock rows participate in stock options-save dirty tracking. */
   function HasChanged() {
      if(this.GameVariable == "SubtitleSize") {
         return false;
      }
      return this.Stock_HasChanged();
   }
   /** @brief Increases only the requested subtitle state; stock controls retain their original input behavior. */
   function Increment() {
      if(this.GameVariable == "SubtitleSize") {
         this.RequestSubtitle(this.State + 1);
      } else {
         this.Stock_Increment();
      }
   }
   /** @brief Decreases only the requested subtitle state instead of sharing the right-arrow action. */
   function Decrement() {
      if(this.GameVariable == "SubtitleSize") {
         this.RequestSubtitle(this.State - 1);
      } else {
         this.Stock_Decrement();
      }
   }
   /** @brief Preserves keyboard cycling with explicit wrap only at the final supported state. */
   function Cycle() {
      if(this.GameVariable == "SubtitleSize") {
         this.RequestSubtitle((this.State + 1) % this.Names.length);
      } else {
         this.Stock_Cycle();
      }
   }
   /** @brief Selects the policy-derived default through normal verified submission, not a direct write. */
   function SetDefault() {
      if(this.GameVariable == "SubtitleSize") {
         this.RequestSubtitle(this.Default);
      } else {
         this.Stock_SetDefault();
      }
   }
   /** @brief Requests the original selection when the screen asks to restore it; accepted work remains cancellable. */
   function RestoreInitialValue() {
      if(this.GameVariable == "SubtitleSize") {
         this.RequestSubtitle(this.Initial);
      } else {
         this.Stock_RestoreInitialValue();
      }
   }
   /** @brief Revokes this row's native context once before discarding movie state; does not promise rollback. */
   function Destroy() {
      if(this.GameVariable == "SubtitleSize") {
         if(this.SubtitleClosed) {
            return;
         }
         this.SubtitleClosed = true;
         this.SubtitlePending = false;
         this.SubtitleReady = false;
         flash.external.ExternalInterface.call("Helen_SubtitleClose");
      }
      this.Stock_Destroy();
   }
