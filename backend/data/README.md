# Party directory

This is a curated snapshot of national and state party records, not a live register. Abbreviations are for display and search. The directory excludes registered unrecognised parties. Separate election labels for disputed groups are represented individually, so counts can differ from counts of parties with final recognition.

- The [Election Commission directory](https://www.eci.gov.in/list-of-political-parties/) and [Chandigarh Gazette, 6 November 2026, tables I and II](https://chandigarh.gov.in/cadmin/uploads/1793962773_471e991a6fe1f036a455.pdf#page=10) provide national and state schedules.
- The [ECI 2024 state party report](https://www.eci.gov.in/eci-backend/public/all_files/GE-2024-statistical-report/21-Performance-of-State-Parties.pdf) and [Bihar 2025 report](https://www.eci.gov.in/eci-backend/public/all_files/election_report/General_Election_to_the_Legislative_Assembly_of_Bihar_October_to_November_2025_Statistical_Report_2025/3-List_Of_Political_Parties_Participated_1763549416.pdf) distinguish electoral groups and include the Bihar RLSP entry.
- Check [recognition orders](https://www.eci.gov.in/recognition-derecognition) and [merger orders](https://www.eci.gov.in/dispute-merger) before refreshing. TVK covers Tamil Nadu and Puducherry. NDPP is incorporated in NPF.

Run `npm run parties:sync` from the backend to preview changes. Use `npm run parties:sync -- --apply` to insert missing records and sync recognition fields. This never removes parties. Resolve mergers and naming conflicts separately to preserve references. The first state is retained for legacy clients. The full states array drives filtering. No election outcomes, affiliations, founding years or scores are inferred.
