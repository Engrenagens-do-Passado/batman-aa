namespace SubtitleSizeModBuilder;

/** @brief Produces PC Scaleform actions for the existing approved numeric menu interface. */
internal static class AccessibilityScripts {
    /** @brief Enters the separate screen through the same stock routing convention as Options. */
    public const string Button = """
        onClipEvent(load){
           function RunAction() {
              _parent.GotoScreen("Accessibility");
           }
           this.ButtonName = "Accessibility";
           Label.Text.text = this.ButtonName;
        }
        """;

    /** @brief Serializes changes through one menu ticket and reads back the committed value before presenting it. */
    public const string Frame = """
        function RefreshCaptions() {
           for(var i = 0; i < 5; i++) {
              this["CaptionRow" + i].Update();
           }
        }
        function Tick() {
           if(this.CaptionPending == undefined || this.CaptionClosed) { return; }
           var status = flash.external.ExternalInterface.call("Helen_SubtitleStatus");
           if(status === 1) { return; }
           var row = this.CaptionPending;
           this.CaptionPending = undefined;
           row.ReadChoice();
           if(status !== 2 || row.State !== this.CaptionRequested) {
              row.Ready = false;
           }
           this.RefreshCaptions();
        }
        function CancelScreen() {
           if(this.CaptionClosed) { return; }
           this.CaptionClosed = true;
           flash.external.ExternalInterface.call("Helen_SubtitleClose");
           ReturnFromScreen();
        }
        flash.external.ExternalInterface.call("FE_SetActiveScreenName","Accessibility");
        this.BackScreen = "Main*";
        this.BackScreenIndex = 6;
        this.FocusIndex = 0;
        this.Flags = 0;
        this.CaptionClosed = false;
        this.Init();
        _root.TriggerEvent("Options");
        this.Title.text = "Accessibility";
        this.AddItem(CaptionRow0,4,1,-1,-1);
        this.AddItem(CaptionRow1,0,2,-1,-1);
        this.AddItem(CaptionRow2,1,3,-1,-1);
        this.AddItem(CaptionRow3,2,4,-1,-1);
        this.AddItem(CaptionRow4,3,0,-1,-1);
        this.RefreshCaptions();
        _rotation = -2;
        """;

    /** @brief Creates a native list row with bounded input, dependency styling and no speculative setting writes. */
    public static string Row(int index) {
        string label = index switch {
            0 => "Captions", 1 => "Caption Size", 2 => "Speaker Names",
            3 => "Speaker Colors", 4 => "Background Opacity",
            _ => throw new ArgumentOutOfRangeException(nameof(index))
        };
        string[] callbacks = ["CaptionEnabled", "Subtitle", "CaptionNames", "CaptionColors", "CaptionBackground"];
        string names = index switch {
            1 => "\"Small\",\"Medium\",\"Large\",\"XL\",\"XXL\",\"XXXL\"",
            4 => "\"0%\",\"25%\",\"50%\",\"75%\",\"100%\"",
            _ => "\"Off\",\"On\""
        };
        string values = index switch { 1 => "1,1.5,2,4,6,8", 4 => "0,1,2,3,4", _ => "0,1" };
        return $$"""
            onClipEvent(load){
               this.RowIndex = {{index}};
               this.LabelName = "{{label}}";
               this.Names = new Array({{names}});
               this.Choices = new Array({{values}});
               this.ReadChoice = function() {
                  var actual = flash.external.ExternalInterface.call("Helen_{{callbacks[index]}}Read");
                  this.Ready = false;
                  this.State = -1;
                  for(var i = 0; i < this.Choices.length; i++) {
                     if(actual === this.Choices[i]) {
                        this.State = i;
                        this.Ready = true;
                     }
                  }
               };
               this.CanChange = function() {
                  if(!this.Ready || this._parent.CaptionClosed || this._parent.CaptionPending != undefined) { return false; }
                  if(this.RowIndex != 0 && (!this._parent.CaptionRow0.Ready || this._parent.CaptionRow0.State != 1)) { return false; }
                  if(this.RowIndex == 3 && (!this._parent.CaptionRow2.Ready || this._parent.CaptionRow2.State != 1)) { return false; }
                  return true;
               };
               this.Update = function() {
                  var enabled = this.CanChange();
                  this.Label.text = this.LabelName;
                  this.Label._alpha = enabled ? 100 : 55;
                  this.ItemText._alpha = enabled ? 100 : 55;
                  this.LeftClicker._visible = enabled && this.State > 0;
                  this.RightClicker._visible = enabled && this.State < this.Names.length - 1;
                  if(!this.Ready) {
                     this.ItemText.text = "Unavailable";
                  } else if(this._parent.CaptionPending == this) {
                     this.ItemText.text = "Applying...";
                  } else {
                     this.ItemText.text = this.Names[this.State];
                  }
               };
               this.RequestChoice = function(next) {
                  if(!this.CanChange() || next < 0 || next >= this.Names.length || next == this.State) { return; }
                  var result = flash.external.ExternalInterface.call("Helen_{{callbacks[index]}}Change",next);
                  if(result === 0) {
                     this._parent.CaptionPending = this;
                     this._parent.CaptionRequested = next;
                  } else if(result !== 1) {
                     this.Ready = false;
                  }
                  this._parent.RefreshCaptions();
               };
               this.Increment = function() { this.RequestChoice(this.State + 1); };
               this.Decrement = function() { this.RequestChoice(this.State - 1); };
               this.Cycle = function() { this.RequestChoice((this.State + 1) % this.Names.length); };
               this.UpdateLRMarkersReal = function() { this.Update(); };
               this.ReadChoice();
               this.Initial = this.State;
               this._visible = true;
               this.Update();
            }
            """;
    }
}
