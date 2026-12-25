   /** @brief Captures each approved native field once; one unavailable source never suppresses the remaining reads or selects a default. */
   function CaptureGraphicsReadState() {
      var result = {Values:new Array(),Available:new Array(),Ready:true};
      for(var field = 0; field < 15; field++) {
         var value = flash.external.ExternalInterface.call("Helen_GraphicsRead_" + field);
         var available = this.IsGraphicsReadValue(field,value);
         result.Available[field] = available;
         result.Values[field] = available ? value : undefined;
         if(!available) {
            result.Ready = false;
         }
      }
      return result;
   }
   /** @brief Checks the normalized menu domain, including the unsupported MSAA hole; zero remains distinct from absent native state. */
   function IsGraphicsReadValue(field,value) {
      if(typeof(value) != "number" || !isFinite(value) || Math.floor(value) !== value || value < 0) {
         return false;
      }
      if(field == 2) {
         return value <= 5 && value != 4;
      }
      if(field == 10 || field == 14) {
         return value <= 2;
      }
      if(field == 12 || field == 13) {
         return value >= 1 && value <= 2147483647;
      }
      return field >= 0 && field < 15 && value <= 1;
   }
