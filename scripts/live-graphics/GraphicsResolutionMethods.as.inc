   /** @brief Marks explicit resolution presentation initialization, independent of whether either catalog succeeded. */
   var InitializationComplete;
   /** @brief Active mode's captured choices, selected from separately owned windowed/fullscreen lists. */
   var ResolutionModes;
   /** @brief Current draft width projected for the existing resolution row. */
   var ResolutionDraftWidth;
   /** @brief Current draft height projected for the existing resolution row. */
   var ResolutionDraftHeight;
   /** @brief Confirmed baseline width projected for dirty-state presentation. */
   var ResolutionInitialWidth;
   /** @brief Confirmed baseline height projected for dirty-state presentation. */
   var ResolutionInitialHeight;
   /** @brief Last windowed width before a successful local mode switch; absent until windowed mode is visited. */
   var WindowedRememberedWidth;
   /** @brief Height paired with the last visited windowed width. */
   var WindowedRememberedHeight;
   /** @brief Last fullscreen width before a successful local mode switch; absent until fullscreen mode is visited. */
   var FullscreenRememberedWidth;
   /** @brief Height paired with the last visited fullscreen width. */
   var FullscreenRememberedHeight;
   /** @brief Requires actual draft and catalog initialization before exposing the existing resolution row interface. */
   function InitializeResolutionDraft() {
      if(!this.GraphicsCatalogsInitialized || this.GraphicsSnapshot == undefined || this.InitializationComplete) {
         throw new Error("Invalid resolution draft initialization");
      }
      this.InitializationComplete = true;
      this.RefreshResolutionState();
   }
   /** @brief Projects current baseline/draft values without recapturing or replacing missing dimensions. */
   function RefreshResolutionState() {
      this.ResolutionModes = this.GraphicsDraft[0] === 0 ? this.WindowedResolutionModes : this.FullscreenResolutionModes;
      this.ResolutionDraftWidth = this.GraphicsDraft[12];
      this.ResolutionDraftHeight = this.GraphicsDraft[13];
      this.ResolutionInitialWidth = this.GraphicsBaseline[12];
      this.ResolutionInitialHeight = this.GraphicsBaseline[13];
   }
   /** @brief Locates an exact width/height pair in the selected native-derived catalog; absent pairs remain absent. */
   function FindResolutionModeIndex(modes,width,height) {
      for(var index = 0; index < modes.length; index++) {
         if(modes[index].Width === width && modes[index].Height === height) {
            return index;
         }
      }
      return -1;
   }
   /** @brief Updates row projections and returns the actual draft pair's catalog position. */
   function GetResolutionDraftIndex() {
      this.RefreshResolutionState();
      return this.FindResolutionModeIndex(this.ResolutionModes,this.ResolutionDraftWidth,this.ResolutionDraftHeight);
   }
   /** @brief Returns baseline position only within its original display mode, preventing false mode-switch equality. */
   function GetResolutionInitialIndex() {
      this.RefreshResolutionState();
      return this.GraphicsBaseline[0] === this.GraphicsDraft[0] ?
         this.FindResolutionModeIndex(this.ResolutionModes,this.ResolutionInitialWidth,this.ResolutionInitialHeight) : -1;
   }
   /** @brief Requires a successful catalog for the exact current display mode, not a fallback mode. */
   function IsResolutionCatalogAvailable() {
      return (this.GraphicsDraft[0] === 0 && this.WindowedResolutionAvailable) ||
         (this.GraphicsDraft[0] === 1 && this.FullscreenResolutionAvailable);
   }
   /** @brief Displays only an available catalog entry, never undefined or a fabricated resolution. */
   function GetResolutionLabel() {
      var index = this.GetResolutionDraftIndex();
      return this.IsResolutionCatalogAvailable() && index >= 0 ? this.ResolutionModes[index].Label : "Unavailable";
   }
   /** @brief Requires both dimension fields and complete local edit authority before changing either half of a resolution. */
   function CanEditResolution() {
      return this.InitializationComplete && this.IsResolutionCatalogAvailable() && !this.GraphicsClosed &&
         !this.GraphicsPending && !this.GraphicsLocked && !this.GraphicsUnavailable &&
         this.GraphicsSnapshot.Available[12] && this.GraphicsSnapshot.Available[13] &&
         (this.GraphicsSupportedMask & 12288) == 12288;
   }
   /** @brief Selects one supported pair atomically in the local draft and immediately refreshes row presentation. */
   function SetResolutionIndex(index) {
      this.RefreshResolutionState();
      if(!this.CanEditResolution() || typeof(index) != "number" || Math.floor(index) !== index || index < 0 || index >= this.ResolutionModes.length) {
         return false;
      }
      var mode = this.ResolutionModes[index];
      if(!this.IsGraphicsReadValue(12,mode.Width) || !this.IsGraphicsReadValue(13,mode.Height)) {
         return false;
      }
      this.SetGraphicsDraftValue(12,mode.Width);
      this.SetGraphicsDraftValue(13,mode.Height);
      this.RefreshResolutionState();
      this.RefreshRows();
      return true;
   }
   /** @brief Enables the left arrow only when a lower supported choice exists. */
   function CanDecrementResolution() {
      return this.CanEditResolution() && this.GetResolutionDraftIndex() > 0;
   }
   /** @brief Enables the right arrow only when a next supported choice exists, including the first choice for an absent current pair. */
   function CanIncrementResolution() {
      return this.CanEditResolution() && this.GetResolutionDraftIndex() < this.ResolutionModes.length - 1;
   }
   /** @brief Moves left without wrapping to a larger resolution. */
   function DecrementResolution() {
      return this.CanDecrementResolution() ? this.SetResolutionIndex(this.GetResolutionDraftIndex() - 1) : false;
   }
   /** @brief Moves right without wrapping past the largest supported choice. */
   function IncrementResolution() {
      return this.CanIncrementResolution() ? this.SetResolutionIndex(this.GetResolutionDraftIndex() + 1) : false;
   }
   /** @brief Cycles explicit keyboard/controller activation while arrows remain clamped. */
   function ToggleResolution() {
      var next = this.GetResolutionDraftIndex() + 1;
      return this.SetResolutionIndex(next >= this.ResolutionModes.length ? 0 : next);
   }
   /** @brief Restores the confirmed size only when that pair remains in the selected mode's catalog. */
   function RestoreResolutionInitial() {
      this.RefreshResolutionState();
      return this.SetResolutionIndex(this.FindResolutionModeIndex(this.ResolutionModes,this.GraphicsBaseline[12],this.GraphicsBaseline[13]));
   }
   /** @brief Changes mode and supported dimensions together, preserving per-mode choices and the legacy desktop-match rule without partial edits. */
   function SetGraphicsFullscreen(target) {
      if((target !== 0 && target !== 1) || !this.InitializationComplete || !this.CanEdit(1) ||
         !this.GraphicsSnapshot.Available[12] || !this.GraphicsSnapshot.Available[13] || (this.GraphicsSupportedMask & 12288) != 12288) {
         return false;
      }
      if(target === this.GraphicsDraft[0]) { return true; }
      var available = target === 0 ? this.WindowedResolutionAvailable : this.FullscreenResolutionAvailable;
      if(!available) { return false; }
      var modes = target === 0 ? this.WindowedResolutionModes : this.FullscreenResolutionModes;
      var width = target === 0 ? this.WindowedRememberedWidth : this.FullscreenRememberedWidth;
      var height = target === 0 ? this.WindowedRememberedHeight : this.FullscreenRememberedHeight;
      if(width === undefined) {
         width = this.GraphicsDraft[12];
         height = this.GraphicsDraft[13];
      }
      var index = this.FindResolutionModeIndex(modes,width,height);
      if(index < 0) {
         index = this.FindResolutionModeIndex(modes,this.DesktopActualWidth,this.DesktopActualHeight);
      }
      if(index < 0 || !this.IsGraphicsReadValue(12,modes[index].Width) || !this.IsGraphicsReadValue(13,modes[index].Height)) {
         return false;
      }
      if(this.GraphicsDraft[0] === 0) {
         this.WindowedRememberedWidth = this.GraphicsDraft[12];
         this.WindowedRememberedHeight = this.GraphicsDraft[13];
      } else {
         this.FullscreenRememberedWidth = this.GraphicsDraft[12];
         this.FullscreenRememberedHeight = this.GraphicsDraft[13];
      }
      this.SetGraphicsDraftValue(0,target);
      this.SetGraphicsDraftValue(12,modes[index].Width);
      this.SetGraphicsDraftValue(13,modes[index].Height);
      this.RefreshResolutionState();
      this.RefreshRows();
      return true;
   }
