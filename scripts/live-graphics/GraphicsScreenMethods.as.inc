   /** @brief Screen owned by this controller until Destroy detaches it; all fifteen rows must exist before initialization. */
   var Screen;
   /** @brief Optional stock movie frame callback retained while the controller observes accepted operations. */
   var GraphicsPreviousFrame;
   /** @brief Previously focused zero-based row. Each optional panel is a local timeline instance. */
   var ComparisonFocus;
   /** @brief Initialize all staged pairs before the first display. Omitted comparisons never inherit another row's image. */
   function InitializeComparisons() {
      for(var index = 0; index < 15; index++) {
         var panel = this.Screen["Comparison" + (index + 1)];
         if(panel != undefined) {
            panel._visible = false;
         }
      }
      this.ComparisonFocus = -1;
      this.UpdateComparison();
   }
   /** @brief Follow stock focus only. Previewing a pair must never submit an edit or change the draft. */
   function UpdateComparison() {
      var index = this.Screen.FocusIndex;
      if(this.ComparisonFocus == index) {
         return;
      }
      var previous = this.Screen["Comparison" + (this.ComparisonFocus + 1)];
      if(previous != undefined) {
         previous._visible = false;
      }
      this.ComparisonFocus = index;
      if(typeof(index) == "number" && index >= 0 && index < 14 && Math.floor(index) == index) {
         var current = this.Screen["Comparison" + (index + 1)];
         if(current != undefined) {
            current._visible = true;
         }
      }
   }
   /** @brief Prevents reinitialization from replacing native ownership or discarding an accepted operation. */
   var GraphicsScreenInitialized;
   /** @brief Requires the screen and pack policy before native reads; initializes draft and catalogs before any row update, then installs one ordinary-frame observer. */
   function InitializeGraphicsScreen(screen,supportedMask,policy) {
      if(this.GraphicsScreenInitialized || screen == undefined || typeof(screen.ReUpdate) != "function" ||
         screen.GraphicsOptionsController != undefined ||
         (screen.onEnterFrame != undefined && typeof(screen.onEnterFrame) != "function")) {
         throw new Error("Invalid graphics screen ownership");
      }
      for(var row = 1; row <= 15; row++) {
         if(screen["GraphicsRow" + row] == undefined || typeof(screen["GraphicsRow" + row].Update) != "function") {
            throw new Error("Missing graphics screen row");
         }
      }
      if(policy == undefined || typeof(policy.Windowed) != "function" || typeof(policy.Fullscreen) != "function") {
         throw new Error("Missing graphics resolution policy");
      }
      this.InitializeGraphicsDraft(supportedMask);
      this.InitializeGraphicsCatalogs(policy);
      this.InitializeResolutionDraft();
      this.Screen = screen;
      this.GraphicsPreviousFrame = screen.onEnterFrame;
      this.GraphicsScreenInitialized = true;
      screen.GraphicsOptionsController = this;
      screen.onEnterFrame = this.GraphicsScreenFrame;
      this.RefreshRows();
      this.InitializeComparisons();
   }
   /** @brief Runs with the movie clip as this, preserves its stock callback receiver and observes only accepted operations. */
   function GraphicsScreenFrame() {
      var controller = this.GraphicsOptionsController;
      if(controller.GraphicsPreviousFrame != undefined) {
         controller.GraphicsPreviousFrame.call(this);
      }
      if(!controller.GraphicsClosed) {
         controller.UpdateComparison();
      }
      if(!controller.GraphicsClosed && controller.GraphicsPending) {
         controller.ObserveGraphicsDraft();
         if(!controller.GraphicsPending) {
            controller.RefreshRows();
         }
      }
   }
   /** @brief Updates every registered graphics row and stock focus presentation after a coherent state transition. */
   function RefreshRows() {
      for(var row = 1; row <= 15; row++) {
         this.Screen["GraphicsRow" + row].Update();
      }
      this.Screen.ReUpdate();
   }
   /** @brief Revokes native delivery exactly once and restores the original frame callback without rolling back settings. */
   function Destroy() {
      if(this.GraphicsClosed) {
         return true;
      }
      this.CloseGraphicsDraft();
      this.Screen.onEnterFrame = this.GraphicsPreviousFrame;
      delete this.Screen.GraphicsOptionsController;
      return true;
   }
