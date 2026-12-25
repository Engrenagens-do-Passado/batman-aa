   /** @brief Maps fixed presentation rows to normalized native fields; composite and action rows have no scalar identity. */
   function GetGraphicsFieldForRow(rowIndex) {
      if(typeof(rowIndex) != "number" || Math.floor(rowIndex) !== rowIndex || rowIndex < 1 || rowIndex > 14) {
         return -1;
      }
      var fields = new Array(-1,0,-1,1,2,-1,3,4,5,6,7,8,9,10,11);
      return fields[rowIndex];
   }
   /** @brief Converts an actual normalized scalar to the existing row's display index, including MSAA's reserved state. */
   function GetGraphicsDisplayIndex(field,value) {
      if(field < 0 || !this.IsGraphicsReadValue(field,value)) {
         return -1;
      }
      return field == 2 && value == 5 ? 4 : value;
   }
   /** @brief Exposes the local draft through the established scalar-row interface without modifying native state. */
   function GetDraftIndex(rowIndex) {
      var field = this.GetGraphicsFieldForRow(rowIndex);
      return field < 0 ? -1 : this.GetGraphicsDisplayIndex(field,this.GraphicsDraft[field]);
   }
   /** @brief Exposes only the confirmed baseline as the row's initial value. */
   function GetInitialIndex(rowIndex) {
      var field = this.GetGraphicsFieldForRow(rowIndex);
      return field < 0 ? -1 : this.GetGraphicsDisplayIndex(field,this.GraphicsBaseline[field]);
   }
   /** @brief Immediate reads finish synchronously even when some fields are unavailable; rows never enter a retry-loading state. */
   function AreSettingsLoaded() {
      return this.GraphicsSnapshot != undefined;
   }
   /** @brief Keeps each row's availability independent of unrelated missing fields while honoring terminal protocol failure. */
   function IsUnavailable(rowIndex) {
      var field = this.GetGraphicsFieldForRow(rowIndex);
      return field < 0 || this.GraphicsClosed || this.GraphicsUnavailable || !this.GraphicsSnapshot.Available[field];
   }
   /** @brief Supplies an explicit unavailable label instead of a fabricated setting value. */
   function GetUnavailableLabel(rowIndex) {
      return "Unavailable";
   }
   /** @brief Allows scalar edits only for available, approved fields while no accepted operation is pending or locked. */
   function CanEdit(rowIndex) {
      var field = this.GetGraphicsFieldForRow(rowIndex);
      return !this.IsUnavailable(rowIndex) && !this.GraphicsPending && !this.GraphicsLocked &&
         (this.GraphicsSupportedMask & (1 << field)) != 0;
   }
   /** @brief Moves one display step, clamps arrow movement, and wraps only explicit activation; all writes remain in the draft. */
   function ChangeGraphicsRow(rowIndex,direction,wrap) {
      if(!this.CanEdit(rowIndex)) {
         return false;
      }
      var field = this.GetGraphicsFieldForRow(rowIndex);
      var maximum = field == 2 ? 4 : (field == 10 ? 2 : 1);
      var next = this.GetDraftIndex(rowIndex) + direction;
      if(next > maximum && wrap) {
         next = 0;
      }
      if(next < 0 || next > maximum) {
         return false;
      }
      if(field == 0) {
         return this.SetGraphicsFullscreen(next);
      }
      var changed = this.SetGraphicsDraftValue(field,field == 2 && next == 4 ? 5 : next);
      if(changed) {
         this.RefreshRows();
      }
      return changed;
   }
   /** @brief Handles a right arrow without wrapping at the last supported choice. */
   function IncrementSetting(rowIndex) {
      return this.ChangeGraphicsRow(rowIndex,1,false);
   }
   /** @brief Handles a left arrow without accidentally incrementing or wrapping below the first choice. */
   function DecrementSetting(rowIndex) {
      return this.ChangeGraphicsRow(rowIndex,-1,false);
   }
   /** @brief Cycles a keyboard/controller activation through supported display choices. */
   function ToggleSetting(rowIndex) {
      return this.ChangeGraphicsRow(rowIndex,1,true);
   }
   /** @brief Drives the existing label-only Apply row from verified draft state. */
   function CanApply() {
      return this.CanApplyGraphicsDraft();
   }
   /** @brief Submits through the approved worker event without copying draft values into the baseline. */
   function ApplyChanges() {
      var accepted = this.SubmitGraphicsDraft();
      this.RefreshRows();
      return accepted;
   }
   /** @brief Derives the stock quality preset from seven real boolean leaves; missing state is distinct from Custom. */
   function GetGraphicsDetailIndex(values) {
      var bits = 0;
      for(var field = 3; field <= 9; field++) {
         if(!this.IsGraphicsReadValue(field,values[field])) {
            return -1;
         }
         bits = bits | (values[field] << (field - 3));
      }
      if(bits == 0) { return 0; }
      else if(bits == 3) { return 1; }
      else if(bits == 63) { return 2; }
      else if(bits == 127) { return 3; }
      return 4;
   }
   /** @brief Displays the preset implied by the editable quality leaves without a second source of state. */
   function GetDetailLevelDraftIndex() {
      return this.GetGraphicsDetailIndex(this.GraphicsDraft);
   }
   /** @brief Derives the initial preset from the confirmed native baseline, not the last selected preset. */
   function GetDetailLevelInitialIndex() {
      return this.GetGraphicsDetailIndex(this.GraphicsBaseline);
   }
   /** @brief Requires every quality leaf to be available and writable before allowing an atomic local preset edit. */
   function CanEditDetailLevel() {
      for(var row = 6; row <= 12; row++) {
         if(!this.CanEdit(row)) {
            return false;
         }
      }
      return true;
   }
   /** @brief Replaces only the seven quality draft leaves after validating the entire preset; never submits or edits baseline. */
   function SetDetailPreset(index) {
      if(typeof(index) != "number" || Math.floor(index) !== index || index < 0 || index > 3 || !this.CanEditDetailLevel()) {
         return false;
      }
      var bits = new Array(0,3,63,127)[index];
      for(var field = 3; field <= 9; field++) {
         this.SetGraphicsDraftValue(field,(bits >> (field - 3)) & 1);
      }
      this.RefreshRows();
      return true;
   }
   /** @brief Advances activation through the four presets, with Custom and Very High wrapping to Low. */
   function ToggleDetailPreset() {
      var current = this.GetDetailLevelDraftIndex();
      return this.SetDetailPreset(current >= 0 && current < 3 ? current + 1 : 0);
   }
   /** @brief Advances the right arrow only while a higher named preset exists. */
   function IncrementDetailPreset() {
      var current = this.GetDetailLevelDraftIndex();
      return current >= 0 && current < 3 ? this.SetDetailPreset(current + 1) : false;
   }
   /** @brief Moves the left arrow down one preset, treating Custom as immediately above Very High. */
   function DecrementDetailPreset() {
      var current = this.GetDetailLevelDraftIndex();
      return current > 0 ? this.SetDetailPreset(current - 1) : false;
   }
