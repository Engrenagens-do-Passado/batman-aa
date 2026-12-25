namespace BatmanPolicy {
    /** @brief Immutable Batman setting intention; native authorization and transaction execution remain separate requirements. */
    export interface GraphicsEdit {
        /** @brief Direct-menu editable field identity, restricted to the fourteen-field ABI by GraphicsPolicy. */
        readonly Field: number;
        /** @brief Pack-owned INI section; this name does not grant the script file access. */
        readonly Section: string;
        /** @brief Pack-owned setting key to be matched against a host-approved resource binding. */
        readonly Key: string;
        /** @brief Validated encoded native integer, not the normalized menu state. */
        readonly Value: number;
    }
}
