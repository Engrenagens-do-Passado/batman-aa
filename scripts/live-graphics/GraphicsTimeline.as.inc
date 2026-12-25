/** @brief Revokes the current menu generation before returning through the stock navigation path. */
function CancelScreen() {
   if(this.GraphicsOptionsController != undefined) {
      if(!this.GraphicsOptionsController.Destroy()) { return undefined; }
   }
   ReturnFromScreen();
}
flash.external.ExternalInterface.call("FE_SetActiveScreenName","Graphics Options");
this.BackScreen = "OptionsMenu";
this.BackScreenIndex = 1;
this.FocusIndex = 0;
this.Flags = this.FLAG_OPTIONS;
this.Init();
_root.TriggerEvent("Options");
if(this.Title != undefined) {
   this.Title.text = "Graphics Options";
}
this.AddItem(GraphicsRow1,14,1,-1,-1);
this.AddItem(GraphicsRow2,0,2,-1,-1);
this.AddItem(GraphicsRow3,1,3,-1,-1);
this.AddItem(GraphicsRow4,2,4,-1,-1);
this.AddItem(GraphicsRow5,3,5,-1,-1);
this.AddItem(GraphicsRow6,4,6,-1,-1);
this.AddItem(GraphicsRow7,5,7,-1,-1);
this.AddItem(GraphicsRow8,6,8,-1,-1);
this.AddItem(GraphicsRow9,7,9,-1,-1);
this.AddItem(GraphicsRow10,8,10,-1,-1);
this.AddItem(GraphicsRow11,9,11,-1,-1);
this.AddItem(GraphicsRow12,10,12,-1,-1);
this.AddItem(GraphicsRow13,11,13,-1,-1);
this.AddItem(GraphicsRow14,12,14,-1,-1);
this.AddItem(GraphicsRow15,13,0,-1,-1);
GraphicsRow15._visible = true;
var liveController = new rs.ui.LiveGraphicsController();
liveController.InitializeGraphicsScreen(this,14335,liveController.CreateResolutionPolicy());
_rotation = -2;
